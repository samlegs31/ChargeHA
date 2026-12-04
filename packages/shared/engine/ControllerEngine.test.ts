import { describe, it } from "@std/testing/bdd";
import { expect } from "@std/expect";
import { ControllerEngine } from "./ControllerEngine.ts";
import type { EngineSchedule } from "./types.ts";
import type { DayOfWeek } from "../types.ts";
import {
  makeConfig,
  makeEnergy,
  makeInput,
  makeVehicle,
} from "./test-helpers/controller-engine.ts";

describe("ControllerEngine", () => {
  describe("preconditions", () => {
    it("returns none when vehicle has no state", () => {
      const engine = new ControllerEngine();
      const input = makeInput();
      input.vehicles = [{
        id: "V1",
        name: "EV 1",
        mode: "auto",
        priority: 1,
        state: null,
      }];
      const output = engine.decide(input);
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
      expect(d?.detail).toBe("No vehicle state available");
    });

    it("returns none when vehicle is not plugged in", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(
        makeInput({ vehicle: { state: { isPluggedIn: false } } }),
      );
      expect(output.decisions.get("V1")?.action).toBe("none");
    });

    it("returns none when vehicle is away from home", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(
        makeInput({ vehicle: { state: { isHome: false } } }),
      );
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
      expect(d?.detail).toContain("Away from home");
    });

    it("returns none when home location is not confirmed", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(
        makeInput({ vehicle: { state: { isHome: null } } }),
      );
      const decision = output.decisions.get("V1");
      expect(decision?.action).toBe("none");
      expect(decision?.detail).toContain("Home location not confirmed");
    });

    it("stops when battery is at charge limit", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(
        makeInput({
          vehicle: {
            state: { batteryLevel: 80, chargeLimit: 80, isCharging: true },
          },
        }),
      );
      expect(output.decisions.get("V1")?.action).toBe("stop");
    });

    it("returns none when battery at limit and already stopped", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(
        makeInput({
          vehicle: {
            state: { batteryLevel: 80, chargeLimit: 80, isCharging: false },
          },
        }),
      );
      expect(output.decisions.get("V1")?.action).toBe("none");
    });
  });

  describe("mode dispatch", () => {
    it("stops when mode is stop and vehicle is charging", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(
        makeInput({ vehicle: { mode: "stop", state: { isCharging: true } } }),
      );
      expect(output.decisions.get("V1")?.action).toBe("stop");
    });

    it("keeps STOP absolute when global charging control is disabled", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: { chargingEnabled: false },
        vehicle: { mode: "stop", state: { isCharging: true } },
      }));
      const decision = output.decisions.get("V1");
      expect(decision?.action).toBe("stop");
      expect(decision?.reason).toBe("mode_stop");
    });

    it("starts at max amps in charge_now mode", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(
        makeInput({ vehicle: { mode: "charge_now" } }),
      );
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("start");
      expect(d?.targetAmps).toBe(32);
    });
  });

  describe("solar tracking", () => {
    it("starts charging when excess solar exceeds minimum amps", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(
        makeInput({
          energyOverrides: { solarProductionW: 5000, gridPowerW: -3000 },
        }),
      );
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("start");
      expect(d?.targetAmps).toBeGreaterThanOrEqual(5);
    });

    it("does not start when solar is below minimum generation", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(
        makeInput({
          energyOverrides: { solarProductionW: 500, gridPowerW: 1000 },
        }),
      );
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
    });

    it("starts grace period when solar drops below minimum amps while charging", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();

      // Tick 1: start charging with good solar
      engine.decide(makeInput({
        vehicle: { state: { isCharging: false } },
        energyOverrides: { gridPowerW: -5000 },
        timestamp: baseTimestamp,
      }));

      // Tick 2: solar drops significantly, vehicle is now charging at 5A (min)
      // gridPowerW = 2000 means importing 2kW. With add-back: -2000 + (5*230) = -850W → 0.
      // targetAmps = 0 < chargeAmpsMin → insufficient solar → grace period
      const output = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 5 } },
        energyOverrides: { solarProductionW: 1500, gridPowerW: 2000 },
        timestamp: baseTimestamp + 60_000,
      }));
      const d = output.decisions.get("V1");
      // Already at min amps — grace period active, no adjustment needed
      expect(d?.action).toBe("none");
      expect(d?.detail).toContain("Grace period");
    });

    it("stops after grace period expires (solar_only mode)", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();

      // Tick 1: start with good solar
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -5000 },
        timestamp: baseTimestamp,
      }));

      // Tick 2: solar drops — enters grace period
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 5 } },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 500 },
        timestamp: baseTimestamp + 1000,
      }));

      // Tick 3: well past grace period (7 minutes later)
      const output = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 5 } },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 500 },
        timestamp: baseTimestamp + 7 * 60 * 1000,
      }));

      expect(output.decisions.get("V1")?.action).toBe("stop");
    });

    it("respects cooldown after stopping", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();

      // Tick 1: charging with solar
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -5000 },
        timestamp: baseTimestamp,
      }));

      // Tick 2: solar drops — enters grace
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 5 } },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 500 },
        timestamp: baseTimestamp + 1000,
      }));

      // Tick 3: grace expires — stops, enters cooldown
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 5 } },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 500 },
        timestamp: baseTimestamp + 7 * 60 * 1000,
      }));

      // Tick 4: solar returns but cooldown is active — should NOT start
      const output = engine.decide(makeInput({
        vehicle: { state: { isCharging: false } },
        energyOverrides: { gridPowerW: -5000 },
        timestamp: baseTimestamp + 8 * 60 * 1000,
      }));

      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
      expect(d?.detail).toContain("Cooldown");
    });

    it("ignores legacy solar_grid mode outside schedules", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: { solarTrackingMode: "solar_grid" },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 500 },
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
      expect(d?.targetAmps).toBe(null);
      expect(d?.detail).not.toContain("solar+grid");
    });

    it("uses reported single-phase over threePhaseCharger flag while charging", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: {
          threePhaseCharger: true,
          consumptionExcludesCharging: true,
        },
        vehicle: {
          state: {
            isCharging: true,
            chargeAmps: 5,
            chargeAmpsMax: 10,
            chargerPhases: 1,
          },
        },
        energyOverrides: { solarProductionW: 3000, gridPowerW: -2300 },
      }));
      const d = output.decisions.get("V1");
      expect(d?.targetAmps).toBe(10);
    });
  });

  describe("amp debouncing", () => {
    it("jumps directly to target when starting from not charging", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        energyOverrides: { gridPowerW: -5000 },
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("start");
      expect(d?.targetAmps).toBeGreaterThan(5);
    });

    it("applies large changes immediately", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();

      // Tick 1: start charging at 10A
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -5000 },
        timestamp: baseTimestamp,
      }));

      // Tick 2: large solar increase — target jumps well above threshold
      const output = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -8000 },
        timestamp: baseTimestamp + 10_000,
      }));

      const d = output.decisions.get("V1");
      // Large change (>2A), should apply immediately
      expect(d?.action).toBe("adjust_amps");
      expect(d?.targetAmps).toBeGreaterThan(12);
    });

    it("holds small changes until settled", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();

      // At 10A charging (2300W), gridPowerW=-300 → available=2600W → target=11A
      // 1A diff is within debounce threshold
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -300 },
        timestamp: baseTimestamp,
      }));

      // Tick 2: same target, only 60s later — should still hold
      const output = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -300 },
        timestamp: baseTimestamp + 60_000,
      }));

      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
    });

    it("applies small changes after settle time elapses", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();

      // At 10A charging (2300W), gridPowerW=-300 → available=2600W → target=11A
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -300 },
        timestamp: baseTimestamp,
      }));

      // Tick 2: same target, 4 minutes later — past 3min settle time
      const output = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -300 },
        timestamp: baseTimestamp + 4 * 60_000,
      }));

      const d = output.decisions.get("V1");
      expect(d?.action).toBe("adjust_amps");
    });

    it("honours ampDebounceThreshold from config", () => {
      // With threshold=4, a 3A change should be debounced (would apply
      // immediately at the default threshold=2).
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();

      // At 10A charging (2300W), gridPowerW=-700 → available=3000W → target=13A
      // 3A difference is within threshold=4, so should be held.
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -700 },
        configOverrides: { ampDebounceThreshold: 4 },
        timestamp: baseTimestamp,
      }));

      const output = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -700 },
        configOverrides: { ampDebounceThreshold: 4 },
        timestamp: baseTimestamp + 60_000,
      }));

      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
    });

    it("honours ampDebounceSettleMinutes from config", () => {
      // With settle=10 minutes, a 1A change at 4 minutes should still be held
      // (would apply at the default settle=3).
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();

      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -300 },
        configOverrides: { ampDebounceSettleMinutes: 10 },
        timestamp: baseTimestamp,
      }));

      const output = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -300 },
        configOverrides: { ampDebounceSettleMinutes: 10 },
        timestamp: baseTimestamp + 4 * 60_000,
      }));

      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
    });

    it("honours ampDebounceSettleSeconds and prefers it over minutes", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();
      const cfg = {
        ampDebounceSettleSeconds: 15,
        ampDebounceSettleMinutes: 10,
      };

      // Tick 1: 10A charging, +1A upward demand -> pending started
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -300 },
        configOverrides: cfg,
        timestamp: baseTimestamp,
      }));

      // At 10s (< 15s) still held
      const held = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -300 },
        configOverrides: cfg,
        timestamp: baseTimestamp + 10_000,
      }));
      expect(held.decisions.get("V1")?.action).toBe("none");

      // At 15s -> applied without waiting 10 minutes
      const applied = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -300 },
        configOverrides: cfg,
        timestamp: baseTimestamp + 15_000,
      }));
      expect(applied.decisions.get("V1")?.action).toBe("adjust_amps");
      expect(applied.decisions.get("V1")?.targetAmps).toBe(11);
    });

    it("applies small rises immediately when settle seconds is 0", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -300 },
        configOverrides: { ampDebounceSettleSeconds: 0 },
        timestamp: Date.now(),
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("adjust_amps");
      expect(d?.targetAmps).toBe(11);
    });
  });

  describe("schedules", () => {
    it("charges at schedule amps when charge schedule is active", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const output = engine.decide({
        ...makeInput({ configOverrides: { timezone: "UTC" } }),
        now,
        schedules: [{
          id: "s1",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 16,
          chargeLimitPct: null,
          enabled: true,
        }],
      });
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("start");
      expect(d?.targetAmps).toBe(16);
    });

    it("stops when blockout schedule is active", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const output = engine.decide({
        ...makeInput({
          vehicle: { state: { isCharging: true, chargeAmps: 10 } },
          configOverrides: { timezone: "UTC" },
        }),
        now,
        schedules: [{
          id: "s1",
          vehicleId: null,
          scheduleType: "blockout",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: null,
          chargeLimitPct: null,
          enabled: true,
        }],
      });
      expect(output.decisions.get("V1")?.action).toBe("stop");
    });

    it("CHARGE NOW remains immediate during a blockout", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const output = engine.decide({
        ...makeInput({
          vehicle: { mode: "charge_now" },
          configOverrides: { timezone: "UTC" },
        }),
        now,
        schedules: [{
          id: "blockout-charge-now",
          vehicleId: null,
          scheduleType: "blockout",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: null,
          chargeLimitPct: null,
          enabled: true,
        }],
      });
      expect(output.decisions.get("V1")?.reason).toBe("charge_now");
      expect(output.decisions.get("V1")?.action).toBe("start");
    });

    it("SOLAR + clock uses excess-solar-only logic outside schedules", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: {
          solarTrackingEnabled: false,
          solarTrackingMode: "solar_grid",
          solarReference: "gross",
        },
        energyOverrides: {
          solarProductionW: 5000,
          gridPowerW: 1000,
        },
      }));

      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
      expect(d?.reason).toBe("solar_tracking");
    });

    it("SOLAR ONLY ignores an active charge schedule", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const output = engine.decide({
        ...makeInput({
          vehicle: {
            mode: "vacation",
            state: {
              isCharging: false,
              batteryLevel: 50,
            },
          },
          configOverrides: { timezone: "UTC" },
          energyOverrides: { gridPowerW: 5000 },
        }),
        now,
        schedules: [{
          id: "s-vacation",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 16,
          chargeLimitPct: 80,
          enabled: true,
        }],
      });

      const d = output.decisions.get("V1");
      expect(d?.reason).toBe("vacation");
      expect(d?.action).toBe("none");
      expect(d?.checks.some((check) => check.check === "charge_schedule"))
        .toBe(false);
    });

    it("CHARGE NOW ignores an active charge schedule", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const output = engine.decide({
        ...makeInput({
          vehicle: {
            mode: "charge_now",
            state: {
              isCharging: false,
              batteryLevel: 50,
            },
          },
          configOverrides: { timezone: "UTC" },
        }),
        now,
        schedules: [{
          id: "s-charge-now",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 12,
          chargeLimitPct: 80,
          enabled: true,
        }],
      });

      const d = output.decisions.get("V1");
      expect(d?.reason).toBe("charge_now");
      expect(d?.action).toBe("start");
      expect(d?.targetAmps).toBe(32);
      expect(d?.checks.some((check) => check.check === "charge_schedule"))
        .toBe(false);
    });

    it("STOP remains absolute during an active charge schedule", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const output = engine.decide({
        ...makeInput({
          vehicle: {
            mode: "stop",
            state: { isCharging: true, chargeAmps: 16 },
          },
          configOverrides: { timezone: "UTC" },
        }),
        now,
        schedules: [{
          id: "s-stop",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 16,
          chargeLimitPct: null,
          enabled: true,
        }],
      });

      const d = output.decisions.get("V1");
      expect(d?.reason).toBe("mode_stop");
      expect(d?.action).toBe("stop");
      expect(d?.checks.some((check) => check.check === "charge_schedule"))
        .toBe(false);
    });

    it("active SOLAR + clock schedule ignores home-battery protection", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const output = engine.decide({
        ...makeInput({
          configOverrides: {
            timezone: "UTC",
            batteryPriorityEnabled: true,
            batteryPriorityLimit: 80,
            batteryDischargeToleranceW: 0,
          },
          energyOverrides: { batterySoc: 20, batteryPowerW: 2500 },
        }),
        now,
        schedules: [{
          id: "s-battery-bypass",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 16,
          chargeLimitPct: null,
          enabled: true,
        }],
      });

      const d = output.decisions.get("V1");
      expect(d?.reason).toBe("schedule");
      expect(d?.action).toBe("start");
      expect(d?.targetAmps).toBe(16);
      expect(d?.checks.some((check) => check.check === "battery_priority"))
        .toBe(false);
      expect(d?.checks.some((check) => check.check === "battery_discharge"))
        .toBe(false);
    });

    it("keeps schedule authoritative when charge limit is reached", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const output = engine.decide({
        ...makeInput({
          vehicle: {
            state: {
              batteryLevel: 85,
              isCharging: true,
              chargeAmps: 16,
            },
          },
          energyOverrides: { gridPowerW: -5000 },
          configOverrides: { timezone: "UTC" },
        }),
        now,
        schedules: [{
          id: "s1",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 16,
          chargeLimitPct: 80,
          enabled: true,
        }],
      });
      const d = output.decisions.get("V1");
      expect(d?.reason).toBe("schedule");
      expect(d?.action).toBe("stop");
      expect(d?.scheduleLimitContext?.scheduleLimitPct).toBe(80);
    });

    it("enforces strict priority: STOP beats schedule, schedule beats oscillation pause, blockout, energy loss, battery protection, and low solar", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const allDays: DayOfWeek[] = [
        "mon",
        "tue",
        "wed",
        "thu",
        "fri",
        "sat",
        "sun",
      ];
      const schedules: EngineSchedule[] = [
        {
          id: "b1",
          vehicleId: null,
          scheduleType: "blockout",
          startTime: "02:00",
          endTime: "06:00",
          days: allDays,
          chargeAmps: null,
          chargeLimitPct: null,
          enabled: true,
        },
        {
          id: "c1",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: allDays,
          chargeAmps: 16,
          chargeLimitPct: 80,
          enabled: true,
        },
      ];

      // Priority 1a: STOP handles missing vehicle state without crashing.
      const stopNullOut = engine.decide({
        ...makeInput({
          vehicle: { mode: "stop", state: null },
          configOverrides: { timezone: "UTC" },
        }),
        now,
        schedules,
      });
      expect(stopNullOut.decisions.get("V1")?.action).toBe("none");
      expect(stopNullOut.decisions.get("V1")?.reason).toBe("mode_stop");

      // Priority 1b: STOP stops an active charge regardless of preconditions/schedules.
      const stopUnpluggedOut = engine.decide({
        ...makeInput({
          vehicle: {
            mode: "stop",
            state: { isCharging: true, isPluggedIn: false, chargeAmps: 16 },
          },
          configOverrides: { timezone: "UTC" },
        }),
        now,
        schedules,
      });
      expect(stopUnpluggedOut.decisions.get("V1")?.action).toBe("stop");
      expect(stopUnpluggedOut.decisions.get("V1")?.reason).toBe("mode_stop");

      // Priority 2: active charge schedule bypasses oscillation pause, blockout,
      // energy outage, battery protection, and solar minimums.
      const scheduledOut = engine.decide({
        ...makeInput({
          configOverrides: {
            timezone: "UTC",
            oscillationPaused: true,
            batteryPriorityEnabled: true,
            batteryPriorityLimit: 95,
            batteryDischargeToleranceW: 0,
            batteryDischargeGraceMinutes: 0,
            minSolarGenerationKw: 10,
            minExcessSolarKw: 10,
          },
          energy: null,
        }),
        now,
        schedules,
        energyUnavailable: true,
        energyUnavailableDetail: "Energy inverter poll failed",
        runtimeConfigOverrides: new Map([
          ["V1", {
            oscillationPaused: true,
            gracePeriodMinutes: 0,
            batteryDischargeGraceMinutes: 0,
          }],
        ]),
      });

      const d = scheduledOut.decisions.get("V1");
      expect(d?.reason).toBe("schedule");
      expect(d?.action).toBe("start");
      expect(d?.targetAmps).toBe(16);
      expect(d?.checks.some((c) => c.check === "battery_priority")).toBe(false);
      expect(d?.checks.some((c) => c.check === "battery_discharge")).toBe(
        false,
      );
      expect(d?.checks.some((c) => c.check === "blockout_schedule")).toBe(
        false,
      );
      expect(d?.checks.some((c) => c.check === "energy_availability")).toBe(
        false,
      );
      expect(d?.checks.some((c) => c.check === "solar_tracking")).toBe(false);
    });

    it("resets all runtime timers, debounce, cooldown, and control flags when entering a schedule", () => {
      const engine = new ControllerEngine();
      const baseTs = Date.UTC(2026, 0, 1, 1, 50, 0);

      // Build real timer state beforehand (energy outage + battery discharge)
      // plus remaining fields directly on controlState.
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        configOverrides: {
          timezone: "UTC",
          batteryPriorityEnabled: true,
          batteryPriorityLimit: 20,
          batteryDischargeToleranceW: 100,
          batteryDischargeGraceMinutes: 3,
        },
        energyOverrides: {
          batterySoc: 80,
          batteryPowerW: 900,
          gridPowerW: -3000,
        },
        timestamp: baseTs,
      }));
      const cs = engine.getControlState("V1");
      cs.graceStartedAt = baseTs;
      cs.graceNotified = true;
      cs.cooldownUntil = baseTs + 30 * 60_000;
      cs.blockoutChargeNotified = true;
      cs.pendingAmps = 12;
      cs.pendingSince = baseTs;
      cs.solarSafeStartPending = true;
      cs.energyUnavailableStartedAt = baseTs;
      cs.allocatedAmps = 10;

      // Enter active schedule at 02:00Z with simultaneous disturbances.
      const scheduleNow = new Date(Date.UTC(2026, 0, 1, 2, 0, 0));
      const out = engine.decide({
        ...makeInput({
          vehicle: { state: { isCharging: true, chargeAmps: 10 } },
          configOverrides: {
            timezone: "UTC",
            oscillationPaused: true,
            batteryPriorityEnabled: true,
            batteryPriorityLimit: 90,
            batteryDischargeToleranceW: 0,
          },
          energyOverrides: {
            batterySoc: 10,
            batteryPowerW: 3000,
            solarProductionW: 0,
            gridPowerW: 3000,
          },
          timestamp: scheduleNow.getTime(),
        }),
        now: scheduleNow,
        schedules: [{
          id: "s-reset",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 16,
          chargeLimitPct: null,
          enabled: true,
        }],
        energyUnavailable: true,
      });

      expect(out.decisions.get("V1")?.action).toBe("adjust_amps");
      expect(out.decisions.get("V1")?.targetAmps).toBe(16);
      expect(cs.graceStartedAt).toBeNull();
      expect(cs.graceNotified).toBe(false);
      expect(cs.cooldownUntil).toBeNull();
      expect(cs.batteryDischargeStartedAt).toBeNull();
      expect(cs.blockoutChargeNotified).toBe(false);
      expect(cs.pendingAmps).toBeNull();
      expect(cs.pendingSince).toBeNull();
      expect(cs.solarSafeStartPending).toBe(false);
      expect(cs.energyUnavailableStartedAt).toBeNull();
      expect(cs.allocatedAmps).toBeNull();
    });

    it("maintains scheduled charge over 15+ minutes under disturbances and starts fresh grace after schedule ends", () => {
      const engine = new ControllerEngine();
      const allDays: DayOfWeek[] = [
        "mon",
        "tue",
        "wed",
        "thu",
        "fri",
        "sat",
        "sun",
      ];
      const schedules: EngineSchedule[] = [
        {
          id: "s-window",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: allDays,
          chargeAmps: 16,
          chargeLimitPct: 80,
          enabled: true,
        },
        {
          id: "b-overlap",
          vehicleId: null,
          scheduleType: "blockout",
          startTime: "02:05",
          endTime: "02:10",
          days: allDays,
          chargeAmps: null,
          chargeLimitPct: null,
          enabled: true,
        },
      ];
      const configOverrides = {
        timezone: "UTC",
        batteryPriorityEnabled: true,
        batteryPriorityLimit: 50,
        batteryDischargeToleranceW: 100,
        batteryDischargeGraceMinutes: 3,
        gracePeriodMinutes: 3,
        cooldownPeriodMinutes: 10,
      };

      // Pre-schedule: start a battery-discharge grace timer at 01:55 so it would
      // already be expired (> 3 min) once 02:00 arrives if not reset.
      const preDate = new Date(Date.UTC(2026, 0, 1, 1, 55, 0));
      engine.decide({
        ...makeInput({
          vehicle: { state: { isCharging: true, chargeAmps: 8 } },
          configOverrides,
          energyOverrides: {
            batterySoc: 80,
            batteryPowerW: 900,
            solarProductionW: 3000,
            gridPowerW: -2000,
          },
          timestamp: preDate.getTime(),
        }),
        now: preDate,
        schedules,
      });

      // Run 20 ticks across 02:00 -> 02:19 with alternating energy losses,
      // zero solar, low home battery SOC, heavy discharge, blockout & pause.
      let isCharging = false;
      let chargeAmps = 0;
      for (let min = 0; min < 20; min++) {
        const now = new Date(Date.UTC(2026, 0, 1, 2, min, 0));
        const out = engine.decide({
          ...makeInput({
            vehicle: { state: { isCharging, chargeAmps } },
            configOverrides: {
              ...configOverrides,
              oscillationPaused: min % 2 === 0,
            },
            energy: min >= 4 && min <= 10 ? null : makeEnergy({
              solarProductionW: min % 3 === 0 ? 0 : 1200,
              gridPowerW: 4000,
              batterySoc: 15,
              batteryPowerW: 2500,
            }),
            timestamp: now.getTime(),
          }),
          now,
          schedules,
          energyUnavailable: min >= 4 && min <= 10,
        });
        const d = out.decisions.get("V1")!;
        expect(d.reason).toBe("schedule");
        expect(d.action).not.toBe("stop");
        expect(d.targetAmps).toBe(16);
        if (d.action === "start" || d.action === "adjust_amps") {
          isCharging = true;
          chargeAmps = d.targetAmps!;
        }
      }
      expect(isCharging).toBe(true);
      expect(chargeAmps).toBe(16);

      // Priority 3 after schedule ends (06:00): normal home battery protection
      // resumes and stops cleanly once battery priority triggers, without stale timers.
      const postFirst = new Date(Date.UTC(2026, 0, 1, 6, 0, 0));
      const postOut1 = engine.decide({
        ...makeInput({
          vehicle: { state: { isCharging: true, chargeAmps: 16 } },
          configOverrides,
          energyOverrides: {
            batterySoc: 80,
            batteryPowerW: 900,
            solarProductionW: 5000,
            gridPowerW: -2000,
          },
          timestamp: postFirst.getTime(),
        }),
        now: postFirst,
        schedules,
      });
      // Discharge tolerance is exceeded, but grace is fresh (0s < 3 min), so it does not
      // immediately stop from the stale pre-schedule 01:55 timer.
      expect(postOut1.decisions.get("V1")?.action).not.toBe("stop");
      expect(engine.getControlState("V1").batteryDischargeStartedAt).toBe(
        postFirst.getTime(),
      );

      // 3 minutes later outside schedule -> battery protection expires and stops.
      const postExpired = new Date(Date.UTC(2026, 0, 1, 6, 3, 0));
      const postOut2 = engine.decide({
        ...makeInput({
          vehicle: { state: { isCharging: true, chargeAmps: 16 } },
          configOverrides,
          energyOverrides: {
            batterySoc: 80,
            batteryPowerW: 900,
            solarProductionW: 5000,
            gridPowerW: -2000,
          },
          timestamp: postExpired.getTime(),
        }),
        now: postExpired,
        schedules,
      });
      expect(postOut2.decisions.get("V1")?.action).toBe("stop");
      expect(postOut2.decisions.get("V1")?.reason).toBe("battery_priority");
    });

    it("excludes actively scheduled vehicles from multi-vehicle solar allocation", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const v1 = makeVehicle({ id: "V1", name: "EV 1", priority: 1 });
      const v2 = makeVehicle({ id: "V2", name: "EV 2", priority: 2 });
      const output = engine.decide({
        config: makeConfig({ timezone: "UTC", priorityChargingEnabled: true }),
        vehicles: [v1, v2],
        schedules: [{
          id: "s-v1",
          vehicleId: "V1",
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 16,
          chargeLimitPct: null,
          enabled: true,
        }],
        energy: makeEnergy({ solarProductionW: 3000, gridPowerW: -2300 }),
        now,
        timestamp: now.getTime(),
      });

      const d1 = output.decisions.get("V1");
      const d2 = output.decisions.get("V2");
      expect(d1?.reason).toBe("schedule");
      expect(d1?.action).toBe("start");
      expect(d1?.targetAmps).toBe(16);
      expect(engine.getControlState("V1").allocatedAmps).toBeNull();
      // Only V2 is eligible in SolarAllocator, so it receives solar allocation directly.
      expect(d2?.reason).toBe("solar_tracking");
      expect(d2?.action).toBe("start");
      expect(d2?.targetAmps).toBe(10);
    });
  });

  describe("home battery protection", () => {
    it("stops when home battery is below priority limit", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: {
          batteryPriorityEnabled: true,
          batteryPriorityLimit: 50,
        },
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { batterySoc: 30 },
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("stop");
      expect(d?.detail).toContain("minimum SOC");
    });

    it("proceeds when home battery is above priority limit", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: {
          batteryPriorityEnabled: true,
          batteryPriorityLimit: 50,
        },
        energyOverrides: { batterySoc: 60, gridPowerW: -5000 },
      }));
      // Should proceed to solar tracking and start
      expect(output.decisions.get("V1")?.action).toBe("start");
    });

    it("blocks a new solar charge immediately above discharge tolerance", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: {
          batteryPriorityEnabled: true,
          batteryPriorityLimit: 50,
          batteryDischargeToleranceW: 300,
          batteryDischargeGraceMinutes: 5,
        },
        energyOverrides: {
          batterySoc: 80,
          batteryPowerW: 900,
          gridPowerW: -5000,
        },
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
      expect(d?.detail).toContain("discharging at 900W");
    });

    it("stops only after sustained discharge grace expires", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = 1_000_000;
      const input = makeInput({
        configOverrides: {
          batteryPriorityEnabled: true,
          batteryPriorityLimit: 50,
          batteryDischargeToleranceW: 300,
          batteryDischargeGraceMinutes: 5,
        },
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: {
          batterySoc: 80,
          batteryPowerW: 900,
          gridPowerW: -5000,
        },
        timestamp: baseTimestamp,
      });

      const duringGrace = engine.decide(input).decisions.get("V1");
      expect(duringGrace?.action).not.toBe("stop");

      const afterGrace = engine.decide({
        ...input,
        timestamp: baseTimestamp + 5 * 60_000,
      }).decisions.get("V1");
      expect(afterGrace?.action).toBe("stop");
      expect(afterGrace?.detail).toContain("discharging at 900W");
    });
  });

  describe("allocation", () => {
    it("allocates amps equally across two vehicles", () => {
      const engine = new ControllerEngine();
      const v1 = makeVehicle({ id: "V1", name: "EV 1", priority: 1 });
      const v2 = makeVehicle({ id: "V2", name: "EV 2", priority: 2 });
      const output = engine.decide({
        config: makeConfig(),
        vehicles: [v1, v2],
        schedules: [],
        energy: makeEnergy({ gridPowerW: -5000 }),
        now: new Date("2026-01-01T12:00:00Z"),
        timestamp: Date.now(),
      });
      const d1 = output.decisions.get("V1");
      const d2 = output.decisions.get("V2");
      expect(d1?.action).toBe("start");
      expect(d2?.action).toBe("start");
      // Both should get allocated amps (equal split)
      const total = (d1?.targetAmps ?? 0) + (d2?.targetAmps ?? 0);
      expect(total).toBeGreaterThan(0);
    });

    it("allocates via waterfall when priority charging is enabled", () => {
      const engine = new ControllerEngine();
      // Limited solar: only enough for ~8A total
      const v1 = makeVehicle({ id: "V1", name: "EV 1", priority: 1 });
      const v2 = makeVehicle({ id: "V2", name: "EV 2", priority: 2 });
      const output = engine.decide({
        config: makeConfig({ priorityChargingEnabled: true }),
        vehicles: [v1, v2],
        schedules: [],
        energy: makeEnergy({ gridPowerW: -2000 }),
        now: new Date("2026-01-01T12:00:00Z"),
        timestamp: Date.now(),
      });
      const d1 = output.decisions.get("V1");
      const d2 = output.decisions.get("V2");
      // Priority 1 should get all the amps, priority 2 gets none
      expect(d1?.targetAmps).toBeGreaterThanOrEqual(5);
      expect(d2?.targetAmps).toBe(null);
    });
  });

  describe("solar-only fallback", () => {
    it("stops when energy data is unavailable outside a schedule", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: { solarTrackingEnabled: false },
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energy: null,
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("stop");
      expect(d?.detail).toContain("no usable solar surplus");
    });

    it("marks as suspendable when idle with no schedule or solar", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: { solarTrackingEnabled: false },
        energy: null,
      }));
      expect(output.decisions.get("V1")?.suspendable).toBe(true);
    });
  });

  describe("preconditions — near limit", () => {
    it("does not retry when vehicle stopped within 1% of 100% target", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        vehicle: {
          state: {
            batteryLevel: 99,
            chargeLimit: 100,
            isCharging: false,
          },
        },
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
      expect(d?.detail).toContain("within 1%");
    });
  });

  describe("charge_now — branches", () => {
    it("adjusts amps when charging at wrong rate", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        vehicle: {
          mode: "charge_now",
          state: { isCharging: true, chargeAmps: 10, chargeAmpsMax: 32 },
        },
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("adjust_amps");
      expect(d?.targetAmps).toBe(32);
    });

    it("returns none when already charging at max", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        vehicle: {
          mode: "charge_now",
          state: { isCharging: true, chargeAmps: 32, chargeAmpsMax: 32 },
        },
      }));
      expect(output.decisions.get("V1")?.action).toBe("none");
    });
  });

  describe("min excess solar", () => {
    it("prevents starting when excess solar is below minimum", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: { minExcessSolarKw: 2 },
        energyOverrides: { solarProductionW: 3000, gridPowerW: -500 },
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
      expect(d?.detail).toContain("excess solar below minimum");
    });

    it("lets solar tracking handle fluctuations when already charging", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: { minExcessSolarKw: 5 },
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { solarProductionW: 3000, gridPowerW: -500 },
      }));
      expect(output.decisions.get("V1")?.action).not.toBe("stop");
    });
  });

  // Min solar generation cases live in
  // ControllerEngine.test/solar-battery.test.ts

  describe("grace period — adjust to min amps", () => {
    it("adjusts to min amps during grace when charging above minimum", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();

      // Tick 1: charging
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 15 } },
        energyOverrides: { gridPowerW: -5000 },
        timestamp: baseTimestamp,
      }));

      // Tick 2: solar drops. Add-back: -3000 + 15*230 = 450W → 1A < 5A min
      const output = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 15 } },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 3000 },
        timestamp: baseTimestamp + 60_000,
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("adjust_amps");
      expect(d?.targetAmps).toBe(5);
    });
  });

  describe("legacy solar+grid setting", () => {
    it("does not start from grid when solar is insufficient", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: { solarTrackingMode: "solar_grid" },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 500 },
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
      expect(d?.targetAmps).toBe(null);
      expect(d?.detail).not.toContain("solar+grid");
    });

    it("keeps waiting for excess solar when not charging", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: { solarTrackingMode: "solar_grid" },
        vehicle: { state: { isCharging: false } },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 500 },
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("none");
      expect(d?.targetAmps).toBe(null);
      expect(d?.detail).not.toContain("solar+grid");
    });

    it("stops when grace expires despite legacy solar_grid mode", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();

      engine.decide(makeInput({
        configOverrides: { solarTrackingMode: "solar_grid" },
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -5000 },
        timestamp: baseTimestamp,
      }));

      engine.decide(makeInput({
        configOverrides: { solarTrackingMode: "solar_grid" },
        vehicle: { state: { isCharging: true, chargeAmps: 5 } },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 3000 },
        timestamp: baseTimestamp + 1000,
      }));

      const output = engine.decide(makeInput({
        configOverrides: { solarTrackingMode: "solar_grid" },
        vehicle: { state: { isCharging: true, chargeAmps: 5 } },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 3000 },
        timestamp: baseTimestamp + 7 * 60 * 1000,
      }));
      expect(output.decisions.get("V1")?.action).toBe("stop");
      expect(output.decisions.get("V1")?.detail).toContain(
        "grace period expired",
      );
    });
  });

  describe("blockout — notification tracking", () => {
    it("resets notification flag when vehicle stops during blockout", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const allDays: DayOfWeek[] = [
        "mon",
        "tue",
        "wed",
        "thu",
        "fri",
        "sat",
        "sun",
      ];
      const blockout: EngineSchedule = {
        id: "s1",
        vehicleId: null,
        scheduleType: "blockout",
        startTime: "02:00",
        endTime: "06:00",
        days: allDays,
        chargeAmps: null,
        chargeLimitPct: null,
        enabled: true,
      };

      engine.decide({
        ...makeInput({
          vehicle: { state: { isCharging: true } },
          configOverrides: { timezone: "UTC" },
        }),
        now,
        schedules: [blockout],
      });
      expect(engine.getControlState("V1").blockoutChargeNotified).toBe(true);

      engine.decide({
        ...makeInput({ configOverrides: { timezone: "UTC" } }),
        now,
        schedules: [blockout],
      });
      expect(engine.getControlState("V1").blockoutChargeNotified).toBe(false);
    });
  });

  describe("schedule — branches", () => {
    it("adjusts amps when schedule amps differ from current", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const output = engine.decide({
        ...makeInput({
          vehicle: { state: { isCharging: true, chargeAmps: 10 } },
          configOverrides: { timezone: "UTC" },
        }),
        now,
        schedules: [{
          id: "s1",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 16,
          chargeLimitPct: null,
          enabled: true,
        }],
      });
      expect(output.decisions.get("V1")?.action).toBe("adjust_amps");
    });

    it("returns none when already at schedule amps", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z");
      const output = engine.decide({
        ...makeInput({
          vehicle: { state: { isCharging: true, chargeAmps: 16 } },
          configOverrides: { timezone: "UTC" },
        }),
        now,
        schedules: [{
          id: "s1",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 16,
          chargeLimitPct: null,
          enabled: true,
        }],
      });
      expect(output.decisions.get("V1")?.action).toBe("none");
    });
  });

  describe("allocation — edge cases", () => {
    it("ignores legacy gross reference and uses excess solar", () => {
      const engine = new ControllerEngine();
      const v1 = makeVehicle({ id: "V1", name: "EV 1", priority: 1 });
      const v2 = makeVehicle({ id: "V2", name: "EV 2", priority: 2 });
      const output = engine.decide({
        config: makeConfig({ solarReference: "gross" }),
        vehicles: [v1, v2],
        schedules: [],
        energy: makeEnergy({ solarProductionW: 5000, gridPowerW: 500 }),
        now: new Date("2026-01-01T12:00:00Z"),
        timestamp: Date.now(),
      });
      expect(output.decisions.get("V1")?.action).toBe("none");
    });

    it("uses grid voltage when charger reports low voltage", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        vehicle: { state: { chargerVoltage: 2 } },
        energyOverrides: { gridPowerW: -5000, gridVoltageV: 240 },
      }));
      // 5000W / 240V = 20A
      expect(output.decisions.get("V1")?.targetAmps).toBe(20);
    });

    it("uses config voltage when grid voltage is null", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: { gridVoltage: 230 },
        vehicle: { state: { chargerVoltage: 2 } },
        energyOverrides: { gridPowerW: -5000, gridVoltageV: null },
      }));
      // 5000W / 230V = 21A
      expect(output.decisions.get("V1")?.targetAmps).toBe(21);
    });
  });

  describe("schedules — time matching", () => {
    it("does not match when day is wrong", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T03:00:00Z"); // Thursday
      const output = engine.decide({
        ...makeInput({ configOverrides: { timezone: "UTC" } }),
        now,
        schedules: [{
          id: "s1",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "02:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed"],
          chargeAmps: 16,
          chargeLimitPct: null,
          enabled: true,
        }],
      });
      expect(output.decisions.get("V1")?.detail).not.toContain("schedule");
    });

    it("matches overnight schedule spanning midnight", () => {
      const engine = new ControllerEngine();
      const now = new Date("2026-01-01T23:30:00Z");
      const output = engine.decide({
        ...makeInput({ configOverrides: { timezone: "UTC" } }),
        now,
        schedules: [{
          id: "s1",
          vehicleId: null,
          scheduleType: "charge",
          startTime: "22:00",
          endTime: "06:00",
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 10,
          chargeLimitPct: null,
          enabled: true,
        }],
      });
      expect(output.decisions.get("V1")?.action).toBe("start");
      expect(output.decisions.get("V1")?.targetAmps).toBe(10);
    });

    it("uses local time when no timezone configured", () => {
      const engine = new ControllerEngine();
      const now = new Date();
      const hours = now.getHours();
      const output = engine.decide({
        ...makeInput({ configOverrides: { timezone: "" } }),
        now,
        schedules: [{
          id: "s1",
          vehicleId: null,
          scheduleType: "charge",
          startTime: `${String(hours).padStart(2, "0")}:00`,
          endTime: `${String((hours + 1) % 24).padStart(2, "0")}:00`,
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          chargeAmps: 12,
          chargeLimitPct: null,
          enabled: true,
        }],
      });
      expect(output.decisions.get("V1")?.action).toBe("start");
    });
  });

  describe("legacy solar+grid setting — charging above min", () => {
    it("stops when the excess-solar grace period expires", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();

      // Tick 1: charging at 10A with good solar.
      engine.decide(makeInput({
        configOverrides: { solarTrackingMode: "solar_grid" },
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { gridPowerW: -5000 },
        timestamp: baseTimestamp,
      }));

      // Tick 2: solar drops — grace starts, adjusts to min
      engine.decide(makeInput({
        configOverrides: { solarTrackingMode: "solar_grid" },
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 3000 },
        timestamp: baseTimestamp + 60_000,
      }));

      // Tick 3: grace expires. Legacy solar_grid is intentionally ignored.
      const output = engine.decide(makeInput({
        configOverrides: { solarTrackingMode: "solar_grid" },
        vehicle: { state: { isCharging: true, chargeAmps: 10 } },
        energyOverrides: { solarProductionW: 2000, gridPowerW: 3000 },
        timestamp: baseTimestamp + 7 * 60 * 1000,
      }));
      const d = output.decisions.get("V1");
      expect(d?.action).toBe("stop");
      expect(d?.targetAmps).toBe(null);
      expect(d?.detail).toContain("grace period expired");
    });
  });

  describe("min excess solar — passes when above threshold", () => {
    it("proceeds to solar tracking when excess meets minimum", () => {
      const engine = new ControllerEngine();
      // Excess = -gridPowerW = 3000W = 3kW, threshold = 2kW → passes
      const output = engine.decide(makeInput({
        configOverrides: { minExcessSolarKw: 2 },
        energyOverrides: { solarProductionW: 5000, gridPowerW: -3000 },
      }));
      expect(output.decisions.get("V1")?.action).toBe("start");
    });
  });

  describe("allocation — single vehicle waterfall", () => {
    it("returns empty allocation for single vehicle in waterfall mode", () => {
      const engine = new ControllerEngine();
      const output = engine.decide(makeInput({
        configOverrides: { priorityChargingEnabled: true },
        energyOverrides: { gridPowerW: -5000 },
      }));
      // Single vehicle — allocation returns empty, falls through to per-vehicle calc
      expect(output.decisions.get("V1")?.action).toBe("start");
    });
  });

  describe("amp debounce — target unchanged", () => {
    it("returns none when target matches current amps", () => {
      const engine = new ControllerEngine();
      const baseTimestamp = Date.now();
      // 13A * 230V = 2990W charging. To get target=13A from excess mode:
      // available = -gridPowerW + addBack = -gridPowerW + 2990
      // target = floor(available / 230) = 13 → available must be in [2990, 3220)
      // So -gridPowerW + 2990 = 3000 → gridPowerW = -10
      engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 13 } },
        energyOverrides: { gridPowerW: -10 },
        timestamp: baseTimestamp,
      }));

      const output = engine.decide(makeInput({
        vehicle: { state: { isCharging: true, chargeAmps: 13 } },
        energyOverrides: { gridPowerW: -10 },
        timestamp: baseTimestamp + 31_000,
      }));
      expect(output.decisions.get("V1")?.action).toBe("none");
    });
  });

  describe("schedule end — immediate stop without grace when solar is insufficient", () => {
    const afternoonOffPeak: EngineSchedule = {
      id: "hc-afternoon",
      vehicleId: "V1",
      scheduleType: "charge",
      startTime: "14:40",
      endTime: "17:10",
      days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
      chargeAmps: 28,
      chargeLimitPct: 80,
      enabled: true,
    };

    it("stops immediately at 17:10 on low dusk solar (50W < 0.2kW) instead of 5A grace", () => {
      const engine = new ControllerEngine();
      // 16:09 UTC = 17:09 Europe/Paris (winter CET) — still inside 14:40-17:10
      const beforeEnd = new Date(Date.UTC(2026, 11, 4, 16, 9, 0));
      const during = engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 28, chargePowerKw: 6.2 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            gracePeriodMinutes: 5,
            batteryPriorityEnabled: false,
          },
          energyOverrides: {
            solarProductionW: 50,
            gridPowerW: 6500,
            homeConsumptionW: 6550,
          },
          timestamp: beforeEnd.getTime(),
        }),
        now: beforeEnd,
        schedules: [afternoonOffPeak],
      });
      expect(during.decisions.get("V1")?.action).toBe("none");
      expect(during.decisions.get("V1")?.reason).toBe("schedule");
      expect(engine.getControlState("V1").scheduledChargeActive).toBe(true);

      // 16:10 UTC = 17:10 Europe/Paris — schedule ended, 50W dusk solar
      const atEnd = new Date(Date.UTC(2026, 11, 4, 16, 10, 2));
      const after = engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 28, chargePowerKw: 6.2 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            gracePeriodMinutes: 5,
            batteryPriorityEnabled: false,
          },
          energyOverrides: {
            solarProductionW: 50,
            gridPowerW: 6500,
            homeConsumptionW: 6550,
          },
          timestamp: atEnd.getTime(),
        }),
        now: atEnd,
        schedules: [afternoonOffPeak],
      });
      const d = after.decisions.get("V1");
      expect(d?.action).toBe("stop");
      expect(d?.reason).toBe("no_solar");
      expect(d?.detail).toContain("schedule ended");
      expect(engine.getControlState("V1").graceStartedAt).toBeNull();
    });

    it("stops immediately when daytime cloudy surplus is below 5A and does not arm cooldown", () => {
      const engine = new ControllerEngine();
      const beforeEnd = new Date(Date.UTC(2026, 11, 4, 16, 9, 0));
      engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 28, chargePowerKw: 6.44 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            gracePeriodMinutes: 5,
            cooldownPeriodMinutes: 15,
            batteryPriorityEnabled: false,
          },
          energyOverrides: {
            solarProductionW: 1500,
            gridPowerW: 5800,
            homeConsumptionW: 7300,
          },
          timestamp: beforeEnd.getTime(),
        }),
        now: beforeEnd,
        schedules: [afternoonOffPeak],
      });

      // Schedule ends: 1500W solar > 0.2kW min, but excess = -5800 + 28*230 = 640W -> 2A < 5A
      const atEnd = new Date(Date.UTC(2026, 11, 4, 16, 10, 2));
      const after = engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 28, chargePowerKw: 6.44 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            gracePeriodMinutes: 5,
            cooldownPeriodMinutes: 15,
            batteryPriorityEnabled: false,
          },
          energyOverrides: {
            solarProductionW: 1500,
            gridPowerW: 5800,
            homeConsumptionW: 7300,
          },
          timestamp: atEnd.getTime(),
        }),
        now: atEnd,
        schedules: [afternoonOffPeak],
      });
      const d = after.decisions.get("V1");
      expect(d?.action).toBe("stop");
      expect(d?.reason).toBe("solar_tracking");
      expect(d?.detail).toContain("schedule ended");
      expect(engine.getControlState("V1").cooldownUntil).toBeNull();

      // Next tick: car is stopped and strong solar appears -> can start immediately (no cooldown)
      const solarReturns = new Date(Date.UTC(2026, 11, 4, 16, 11, 0));
      const restart = engine.decide({
        ...makeInput({
          vehicle: { state: { isCharging: false, chargeAmps: 0 } },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            gracePeriodMinutes: 5,
            cooldownPeriodMinutes: 15,
            batteryPriorityEnabled: false,
          },
          energyOverrides: {
            solarProductionW: 4000,
            gridPowerW: -2500,
            homeConsumptionW: 1500,
          },
          timestamp: solarReturns.getTime(),
        }),
        now: solarReturns,
        schedules: [afternoonOffPeak],
      });
      expect(restart.decisions.get("V1")?.action).toBe("start");
      expect(engine.getControlState("V1").scheduledChargeActive).toBe(false);
    });

    it("stops immediately when home-battery discharge supplies the EV at schedule end despite 5-min battery grace", () => {
      const engine = new ControllerEngine();
      const beforeEnd = new Date(Date.UTC(2026, 11, 4, 16, 9, 0));
      engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 16, chargePowerKw: 3.68 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            batteryPriorityEnabled: true,
            batteryPriorityLimit: 90,
            batteryDischargeToleranceW: 300,
            batteryDischargeGraceMinutes: 5,
            gracePeriodMinutes: 5,
          },
          energyOverrides: {
            solarProductionW: 400,
            batterySoc: 95,
            batteryPowerW: 3500,
            gridPowerW: 0,
            homeConsumptionW: 3900,
          },
          timestamp: beforeEnd.getTime(),
        }),
        now: beforeEnd,
        schedules: [afternoonOffPeak],
      });

      const atEnd = new Date(Date.UTC(2026, 11, 4, 16, 10, 2));
      const after = engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 16, chargePowerKw: 3.68 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            batteryPriorityEnabled: true,
            batteryPriorityLimit: 90,
            batteryDischargeToleranceW: 300,
            batteryDischargeGraceMinutes: 5,
            gracePeriodMinutes: 5,
          },
          energyOverrides: {
            solarProductionW: 400,
            batterySoc: 95,
            batteryPowerW: 3500,
            gridPowerW: 0,
            homeConsumptionW: 3900,
          },
          timestamp: atEnd.getTime(),
        }),
        now: atEnd,
        schedules: [afternoonOffPeak],
      });
      const d = after.decisions.get("V1");
      expect(d?.action).toBe("stop");
      expect(d?.reason).toBe("solar_tracking");
      expect(d?.detail).toContain("schedule ended");
      expect(engine.getControlState("V1").batteryDischargeStartedAt).toBeNull();
    });

    it("hands off seamlessly from schedule to sufficient excess solar and then allows normal grace on clouds", () => {
      const engine = new ControllerEngine();
      const beforeEnd = new Date(Date.UTC(2026, 11, 4, 16, 9, 0));
      engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 28, chargePowerKw: 6.44 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            gracePeriodMinutes: 5,
            batteryPriorityEnabled: false,
          },
          energyOverrides: {
            solarProductionW: 4000,
            gridPowerW: 4140, // addBack 28*230 = 6440 -> available = 2300W -> 10A
          },
          timestamp: beforeEnd.getTime(),
        }),
        now: beforeEnd,
        schedules: [afternoonOffPeak],
      });

      // 17:10 Paris: sufficient solar for 10A -> adjusts directly without stopping
      const atEnd = new Date(Date.UTC(2026, 11, 4, 16, 10, 2));
      const handoff = engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 28, chargePowerKw: 6.44 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            gracePeriodMinutes: 5,
            batteryPriorityEnabled: false,
          },
          energyOverrides: {
            solarProductionW: 4000,
            gridPowerW: 4140,
          },
          timestamp: atEnd.getTime(),
        }),
        now: atEnd,
        schedules: [afternoonOffPeak],
      });
      expect(handoff.decisions.get("V1")?.action).toBe("adjust_amps");
      expect(handoff.decisions.get("V1")?.targetAmps).toBe(10);
      expect(engine.getControlState("V1").scheduledChargeActive).toBe(false);

      // 17:15 Paris: passing cloud drops solar -> normal grace period applies (5A)
      const cloudTime = new Date(Date.UTC(2026, 11, 4, 16, 15, 0));
      const cloud = engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 10, chargePowerKw: 2.3 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            gracePeriodMinutes: 5,
            batteryPriorityEnabled: false,
          },
          energyOverrides: {
            solarProductionW: 500,
            gridPowerW: 2000,
          },
          timestamp: cloudTime.getTime(),
        }),
        now: cloudTime,
        schedules: [afternoonOffPeak],
      });
      expect(cloud.decisions.get("V1")?.action).toBe("adjust_amps");
      expect(cloud.decisions.get("V1")?.targetAmps).toBe(5);
      expect(cloud.decisions.get("V1")?.reason).toBe("grace_period");
    });

    it("keeps retrying STOP if vehicle remains charging after a transient stop failure at schedule end", () => {
      const engine = new ControllerEngine();
      const beforeEnd = new Date(Date.UTC(2026, 11, 4, 16, 9, 0));
      engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 28, chargePowerKw: 6.2 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            gracePeriodMinutes: 5,
            batteryPriorityEnabled: false,
          },
          energyOverrides: { solarProductionW: 50, gridPowerW: 6500 },
          timestamp: beforeEnd.getTime(),
        }),
        now: beforeEnd,
        schedules: [afternoonOffPeak],
      });

      const tick1 = new Date(Date.UTC(2026, 11, 4, 16, 10, 2));
      const d1 = engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 28, chargePowerKw: 6.2 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            gracePeriodMinutes: 5,
            batteryPriorityEnabled: false,
          },
          energyOverrides: { solarProductionW: 50, gridPowerW: 6500 },
          timestamp: tick1.getTime(),
        }),
        now: tick1,
        schedules: [afternoonOffPeak],
      }).decisions.get("V1");
      expect(d1?.action).toBe("stop");
      expect(engine.getControlState("V1").scheduledChargeActive).toBe(true);

      // Tick 2: suppose STOP failed transiently so car is still charging
      const tick2 = new Date(Date.UTC(2026, 11, 4, 16, 10, 6));
      const d2 = engine.decide({
        ...makeInput({
          vehicle: {
            state: { isCharging: true, chargeAmps: 28, chargePowerKw: 6.2 },
          },
          configOverrides: {
            timezone: "Europe/Paris",
            minSolarGenerationKw: 0.2,
            gracePeriodMinutes: 5,
            batteryPriorityEnabled: false,
          },
          energyOverrides: { solarProductionW: 50, gridPowerW: 6500 },
          timestamp: tick2.getTime(),
        }),
        now: tick2,
        schedules: [afternoonOffPeak],
      }).decisions.get("V1");
      expect(d2?.action).toBe("stop");
    });
  });
});
