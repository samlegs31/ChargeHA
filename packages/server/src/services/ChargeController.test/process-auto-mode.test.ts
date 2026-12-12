import { afterEach, describe, it } from "@std/testing/bdd";
import { expect } from "@std/expect";
import { assertExists } from "@std/assert";
import { FakeTime } from "@std/testing/time";
import type { CreateScheduleInput } from "../../db/types.ts";
import {
  BASE_ENERGY,
  type ControllerCtx,
  currentScheduleWindow,
  setupController,
  VIN,
} from "../../test-helpers/ChargeControllerHarness.ts";

describe("ChargeController — processAutoMode", () => {
  const activeBlockout = (
    overrides: Partial<CreateScheduleInput> = {},
  ): CreateScheduleInput => {
    const { today, startTime, endTime } = currentScheduleWindow();
    return {
      id: "sched-1",
      vehicleId: null,
      scheduleType: "blockout",
      startTime,
      endTime,
      days: [today],
      chargeAmps: null,
      chargeLimitPct: null,
      enabled: true,
      ...overrides,
    };
  };

  const activeChargeSchedule = (
    overrides: Partial<CreateScheduleInput> = {},
  ): CreateScheduleInput => {
    const { today, startTime, endTime } = currentScheduleWindow();
    return {
      id: "charge-sched",
      vehicleId: VIN,
      scheduleType: "charge",
      startTime,
      endTime,
      days: [today],
      chargeAmps: 16,
      chargeLimitPct: null,
      enabled: true,
      ...overrides,
    };
  };

  let ctx: ControllerCtx | undefined;

  afterEach(() => {
    ctx?.controller.stop();
    ctx?.db.close();
  });

  describe("processAutoMode — blockout handling", () => {
    it("returns none when not charging during blockout", async () => {
      ctx = await setupController({ isCharging: false }, "auto");
      await ctx.db.createSchedule(activeBlockout());
      await ctx.runOneLoop();

      expect(ctx.adapter.commands).not.toContainEqual({ cmd: "stop" });
      const log = await ctx.getLastLogParsed();
      expect(log?.action).toBe("none");
      expect(log?.actionDetail).toContain("Blocked by blockout schedule");
    });
  });

  describe("processAutoMode — schedule handling", () => {
    it("already charging at correct amps returns none", async () => {
      ctx = await setupController(
        { isCharging: true, chargeAmps: 16 },
        "auto",
      );
      await ctx.db.createSchedule(activeChargeSchedule());
      await ctx.runOneLoop();

      expect(ctx.adapter.commands).toEqual([]);
      const log = await ctx.getLastLogParsed();
      expect(log?.action).toBe("none");
      expect(log?.actionDetail).toContain("Already charging at 16A");
    });

    it("adjusts amps when charging at different rate", async () => {
      ctx = await setupController(
        { isCharging: true, chargeAmps: 10 },
        "auto",
      );
      await ctx.db.createSchedule(activeChargeSchedule());
      await ctx.runOneLoop();

      expect(ctx.adapter.commands).toContainEqual({
        cmd: "setAmps",
        args: 16,
      });
      const log = await ctx.getLastLogParsed();
      expect(log?.action).toBe("adjust_amps");
      expect(log?.actionDetail).toContain("Adjust to 16A");
    });

    it("uses chargeAmpsMax when schedule has null chargeAmps", async () => {
      ctx = await setupController({}, "auto");
      await ctx.db.createSchedule(activeChargeSchedule({ chargeAmps: null }));
      await ctx.runOneLoop();

      // chargeAmpsMax = 32 from BASE_STATE
      expect(ctx.adapter.commands).toContainEqual({ cmd: "setAmps", args: 32 });
      expect(ctx.adapter.commands).toContainEqual({ cmd: "start" });
      const log = await ctx.getLastLogParsed();
      expect(log?.targetAmps).toBe(32);
    });

    it("global schedule (vehicleId=null) applies to vehicle", async () => {
      ctx = await setupController({}, "auto");
      await ctx.db.createSchedule(
        activeChargeSchedule({ vehicleId: null, chargeAmps: 20 }),
      );
      await ctx.runOneLoop();

      expect(ctx.adapter.commands).toContainEqual({ cmd: "setAmps", args: 20 });
      const log = await ctx.getLastLogParsed();
      expect(log?.action).toBe("start");
      expect(log?.targetAmps).toBe(20);
    });

    it("keeps the active charge schedule authoritative when its limit is reached", async () => {
      ctx = await setupController(
        { batteryLevel: 70 },
        "auto",
        { ...BASE_ENERGY, gridPowerW: -3000 },
      );
      await ctx.db.createSchedule(
        activeChargeSchedule({ chargeLimitPct: 70 }),
      );
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      assertExists(log);
      expect(
        log.checks.some(
          (c) =>
            c.check === "charge_schedule" && c.result.includes("limit reached"),
        ),
      ).toBe(true);
      expect(log.checks.some((c) => c.check === "solar_tracking")).toBe(false);
      expect(log.action).toBe("none");
      expect(log.actionDetail).toContain("Scheduled charge target reached");
    });

    it("shows 'max' in limit-reached message when schedule has null chargeAmps", async () => {
      ctx = await setupController(
        { batteryLevel: 70 },
        "auto",
        { ...BASE_ENERGY, gridPowerW: -3000 },
      );
      await ctx.db.createSchedule(
        activeChargeSchedule({ chargeLimitPct: 70, chargeAmps: null }),
      );
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      assertExists(log);
      expect(
        log.checks.some(
          (c) =>
            c.check === "charge_schedule" && c.result.includes("@ maxA") &&
            c.result.includes("limit reached"),
        ),
      ).toBe(true);
    });
  });

  describe("min excess solar", () => {
    it("does not stop charging immediately when excess drops below threshold", async () => {
      // Vehicle at 5A (1150W). First loop authorizes solar charging, then grid imports 1500W.
      // Add-back excess = -350W, below the 0.5kW threshold — grace handles, no hard stop.
      ctx = await setupController(
        { isCharging: true, chargeAmps: 5, chargePowerKw: 1.15 },
        "auto",
        { ...BASE_ENERGY, solarProductionW: 3000, gridPowerW: -1000 },
        { min_excess_solar_kw: "0.5" },
      );
      await ctx.runOneLoop();
      ctx.adapter.state = {
        ...ctx.adapter.state,
        isCharging: true,
        chargeAmps: 5,
        chargePowerKw: 1.15,
      };
      ctx.poller.snapshot!.realtime = {
        ...BASE_ENERGY,
        solarProductionW: 3000,
        gridPowerW: 1500,
      };
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      expect(log?.action).not.toBe("stop");
      expect(log?.actionDetail).not.toContain("excess solar below minimum");
    });

    it("prevents starting when excess is below threshold", async () => {
      ctx = await setupController(
        { isCharging: false },
        "auto",
        { ...BASE_ENERGY, solarProductionW: 3000, gridPowerW: 200 },
        { min_excess_solar_kw: "0.5" },
      );
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      expect(log?.action).toBe("none");
      expect(log?.actionDetail).toContain("excess solar below minimum");
    });
  });

  describe("processAutoMode — battery priority", () => {
    it("passes through when battery SoC is above limit", async () => {
      ctx = await setupController(
        {},
        "auto",
        { ...BASE_ENERGY, batterySoc: 90, gridPowerW: -3000 },
        {
          battery_priority_enabled: "true",
          battery_priority_limit: "80",
        },
      );
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      assertExists(log);
      expect(
        log.checks.some(
          (c) => c.check === "battery_priority" && c.result.includes("ok"),
        ),
      ).toBe(true);
      expect(log?.action).toBe("start");
    });

    it("shows no battery data when batterySoc is null", async () => {
      ctx = await setupController(
        {},
        "auto",
        { ...BASE_ENERGY, batterySoc: null, gridPowerW: -3000 },
        {
          battery_priority_enabled: "true",
          battery_priority_limit: "80",
        },
      );
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      assertExists(log);
      expect(
        log.checks.some(
          (c) =>
            c.check === "battery_priority" &&
            c.result.includes("no battery data"),
        ),
      ).toBe(true);
      expect(log?.action).toBe("start");
    });

    it("returns waiting when below limit and not charging", async () => {
      ctx = await setupController(
        { isCharging: false },
        "auto",
        { ...BASE_ENERGY, batterySoc: 40 },
        {
          battery_priority_enabled: "true",
          battery_priority_limit: "80",
        },
      );
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      expect(log?.action).toBe("none");
      expect(log?.actionDetail).toContain("below minimum SOC");
    });

    it("does not wake an asleep vehicle for solar while home battery is below minimum SOC and deduplicates rounded SOC logs", async () => {
      using time = new FakeTime(Date.now());
      ctx = await setupController(
        { isCharging: false, isPluggedIn: true, batteryLevel: 66 },
        "vacation",
        {
          ...BASE_ENERGY,
          solarProductionW: 5000,
          gridPowerW: 0,
          homeConsumptionW: 500,
          batteryPowerW: -4500,
          batterySoc: 52.600001525878906,
          lastUpdated: new Date().toISOString(),
        },
        {
          battery_priority_enabled: "true",
          battery_priority_limit: "90",
        },
      );

      // Vehicle goes to sleep after initial cache seed
      let online = false;
      const adapter = ctx.adapter;
      adapter.isVehicleOnline = () => Promise.resolve(online);
      adapter.wakeVehicle = () => {
        adapter.commands.push({ cmd: "wake" });
        online = true;
        adapter.state.isOnline = true;
        return Promise.resolve(true);
      };

      // Advance past cache staleness (21 min) so requestState would wake if hasSolar were true
      time.tick(21 * 60_000);
      assertExists(ctx.poller.snapshot);
      ctx.poller.snapshot.realtime = {
        ...ctx.poller.snapshot.realtime,
        batterySoc: 52.600001525878906,
        lastUpdated: new Date().toISOString(),
      };
      await ctx.runOneLoop();

      expect(ctx.adapter.commands).not.toContainEqual({ cmd: "wake" });
      const firstLog = await ctx.getLastLogParsed();
      expect(firstLog?.actionDetail).toBe(
        "Waiting — home battery below minimum SOC (53% < 90%)",
      );

      // Sub-percent float jitter (52.7, 52.8, 52.9) all round to 53% -> deduplicated into 1 SQLite row
      for (
        const soc of [52.70000076293945, 52.80000305175781, 52.900001525878906]
      ) {
        time.tick(4_000);
        ctx.poller.snapshot.realtime = {
          ...ctx.poller.snapshot.realtime,
          batterySoc: soc,
          lastUpdated: new Date().toISOString(),
        };
        await ctx.runOneLoop();
      }
      expect(ctx.adapter.commands).not.toContainEqual({ cmd: "wake" });
      const logsWhileWaiting = await ctx.db.logs.getControllerLogs({
        limit: 50,
        offset: 0,
      });
      expect(logsWhileWaiting.total).toBe(1);

      // Once BYD reaches 90%, hasUsefulSolar turns true -> wakes once and starts charging
      time.tick(61_000);
      ctx.poller.snapshot.realtime = {
        ...ctx.poller.snapshot.realtime,
        batterySoc: 90,
        lastUpdated: new Date().toISOString(),
      };
      await ctx.runOneLoop();

      expect(ctx.adapter.commands).toContainEqual({ cmd: "wake" });
      expect(ctx.adapter.commands).toContainEqual({ cmd: "start" });
    });

    it("skips with 'no energy data' when enabled but no energy snapshot", async () => {
      ctx = await setupController({}, "auto", null, {
        battery_priority_enabled: "true",
        battery_priority_limit: "80",
      });
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      assertExists(log);
      expect(
        log.checks.some(
          (c) =>
            c.check === "battery_priority" &&
            c.result.includes("skip (no energy data)"),
        ),
      ).toBe(true);
    });

    it("skips with 'disabled' when battery priority is off", async () => {
      ctx = await setupController(
        {},
        "auto",
        { ...BASE_ENERGY, gridPowerW: -3000 },
      );
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      assertExists(log);
      expect(
        log.checks.some(
          (c) =>
            c.check === "battery_priority" &&
            c.result.includes("skip (disabled)"),
        ),
      ).toBe(true);
    });
  });

  describe("processAutoMode — enforced excess-solar behavior", () => {
    it("shows 'skip (no energy data)' when solar enabled but no energy", async () => {
      ctx = await setupController({}, "auto", null);
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      assertExists(log);
      expect(
        log.checks.some(
          (c) =>
            c.check === "solar_tracking" &&
            c.result.includes("skip (no energy data)"),
        ),
      ).toBe(true);
    });

    it("ignores the legacy solar tracking off switch", async () => {
      ctx = await setupController({}, "auto", BASE_ENERGY, {
        solar_tracking_enabled: "false",
      });
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      assertExists(log);
      expect(
        log.checks.some(
          (c) => c.check === "solar_tracking" && c.result === "disabled",
        ),
      ).toBe(false);
      expect(log.action).toBe("start");
    });

    it("starts from excess solar even when legacy solar tracking is disabled", async () => {
      ctx = await setupController({ isCharging: false }, "auto", BASE_ENERGY, {
        solar_tracking_enabled: "false",
      });
      await ctx.runOneLoop();

      const log = await ctx.getLastLogParsed();
      expect(log?.action).toBe("start");
      expect(log?.actionDetail).toContain("solar tracking");
    });

    it("continues excess-solar control when legacy solar tracking is disabled", async () => {
      ctx = await setupController({ isCharging: true }, "auto", BASE_ENERGY, {
        solar_tracking_enabled: "false",
      });
      await ctx.runOneLoop();

      expect(ctx.adapter.commands).not.toContainEqual({ cmd: "stop" });
      const log = await ctx.getLastLogParsed();
      expect(log?.action).toBe("adjust_amps");
      expect(log?.actionDetail).toContain("solar");
    });
  });
});
