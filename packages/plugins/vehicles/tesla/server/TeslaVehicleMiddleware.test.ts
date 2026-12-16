import { afterEach, beforeEach, describe, it } from "@std/testing/bdd";
import { expect } from "@std/expect";
import { FakeTime } from "@std/testing/time";
import type { VehicleAdapter } from "@chargeha/shared";
import { buildVehicleChargeState } from "@chargeha/shared/test-factories";
import type { VehicleRequestContext } from "../../../types.ts";
import { TeslaVehicleMiddleware } from "./TeslaVehicleMiddleware.ts";
import { Logger } from "@chargeha/server/lib/Logger";
import { MockTeslaAdapter } from "./test-helpers/MockTeslaAdapter.ts";

describe("TeslaVehicleMiddleware", () => {
  const testLogger = new Logger("TeslaMiddleware", "error");

  const ctx = (
    overrides: Partial<VehicleRequestContext> = {},
  ): VehicleRequestContext => ({
    origin: "test",
    traceId: "test",
    hasSolar: false,
    hasSchedule: false,
    hasBlockout: false,
    isHome: true,
    ...overrides,
  });

  const cc = (origin: string) => ({ origin, traceId: "test" });

  let adapter: MockTeslaAdapter;
  let middleware: TeslaVehicleMiddleware;
  let time: FakeTime;

  beforeEach(() => {
    time = new FakeTime();
    adapter = new MockTeslaAdapter();
    middleware = new TeslaVehicleMiddleware(
      adapter as unknown as VehicleAdapter,
      testLogger,
    );
  });

  afterEach(() => {
    time.restore();
  });

  describe("getCachedState", () => {
    it("returns null when no state has been fetched", () => {
      expect(middleware.getCachedState()).toBeNull();
    });

    it("returns state after a fetch", async () => {
      await middleware.requestState(ctx());
      const state = middleware.getCachedState();
      expect(state).not.toBeNull();
      expect(state?.batteryLevel).toBe(60);
    });
  });

  describe("seedState", () => {
    it("seeds state when cache is empty", () => {
      const seeded = buildVehicleChargeState({ batteryLevel: 50 });
      middleware.seedState(seeded);
      expect(middleware.getCachedState()?.batteryLevel).toBe(50);
    });

    it("does not overwrite existing state", async () => {
      await middleware.requestState(ctx());
      middleware.seedState(buildVehicleChargeState({ batteryLevel: 99 }));
      expect(middleware.getCachedState()?.batteryLevel).toBe(60);
    });
  });

  describe("requestState", () => {
    it("fetches on first call (no cache)", async () => {
      await middleware.requestState(ctx());
      expect(adapter.isVehicleOnlineCalls).toBe(1);
      expect(adapter.getChargeStateCalls).toBe(1);
    });

    it("returns cache when fresh", async () => {
      await middleware.requestState(ctx());
      adapter.getChargeStateCalls = 0;
      adapter.isVehicleOnlineCalls = 0;

      const state = await middleware.requestState(ctx());
      expect(state?.batteryLevel).toBe(60);
      expect(adapter.isVehicleOnlineCalls).toBe(0);
      expect(adapter.getChargeStateCalls).toBe(0);
    });

    it("fetches again when cache is stale (idle)", async () => {
      await middleware.requestState(ctx());
      adapter.getChargeStateCalls = 0;
      adapter.isVehicleOnlineCalls = 0;

      time.tick(21 * 60 * 1000); // 21 min > 20 min idle staleness

      await middleware.requestState(ctx());
      expect(adapter.isVehicleOnlineCalls).toBe(1);
      expect(adapter.getChargeStateCalls).toBe(1);
    });

    it("fetches sooner when solar is active", async () => {
      await middleware.requestState(ctx({ hasSolar: true }));
      adapter.getChargeStateCalls = 0;
      adapter.isVehicleOnlineCalls = 0;

      time.tick(11 * 60 * 1000); // 11 min > 10 min can-charge staleness

      await middleware.requestState(ctx({ hasSolar: true }));
      expect(adapter.isVehicleOnlineCalls).toBe(1);
      expect(adapter.getChargeStateCalls).toBe(1);
    });

    it("returns cache (marked offline) when vehicle is offline", async () => {
      // Seed some state so cache exists
      middleware.seedState(
        buildVehicleChargeState({ isOnline: true, batteryLevel: 42 }),
      );
      adapter.isOnline = false;

      // Force stale by advancing past no-state interval
      time.tick(4 * 60 * 1000);

      const state = await middleware.requestState(ctx());
      expect(state?.batteryLevel).toBe(42);
      expect(state?.isOnline).toBe(false);
      expect(adapter.getChargeStateCalls).toBe(0);
    });

    ([
      ["schedule", { hasSchedule: true }],
      ["solar", { hasSolar: true }],
    ] as const).forEach(([label, overrides]) => {
      it(
        `wakes vehicle when ${label} is active and car is asleep`,
        async () => {
          adapter.isOnline = false;

          await middleware.requestState(ctx(overrides));

          expect(adapter.wakeVehicleCalls).toBe(1);
          expect(adapter.getChargeStateCalls).toBe(1);
        },
      );
    });

    it("does not wake during blockout even with schedule", async () => {
      adapter.isOnline = false;

      await middleware.requestState(
        ctx({ hasSchedule: true, hasBlockout: true }),
      );

      expect(adapter.wakeVehicleCalls).toBe(0);
    });

    it("does not wake when no schedule and no solar", async () => {
      adapter.isOnline = false;

      await middleware.requestState(ctx());

      expect(adapter.wakeVehicleCalls).toBe(0);
    });

    it("rate-limits wakes to once per hour", async () => {
      adapter.isOnline = false;

      // First wake succeeds
      await middleware.requestState(ctx({ hasSchedule: true }));
      expect(adapter.wakeVehicleCalls).toBe(1);

      // Simulate car going back to sleep
      adapter.isOnline = false;
      adapter.state = buildVehicleChargeState({ isOnline: false });
      time.tick(30 * 60 * 1000); // 30 min — within cooldown

      await middleware.requestState(ctx({ hasSchedule: true }));
      expect(adapter.wakeVehicleCalls).toBe(1); // No second wake

      // After cooldown expires
      time.tick(31 * 60 * 1000); // Total 61 min

      await middleware.requestState(ctx({ hasSchedule: true }));
      expect(adapter.wakeVehicleCalls).toBe(2);
    });

    it("returns null when wake fails", async () => {
      adapter.isOnline = false;
      adapter.wakeResult = false;

      const state = await middleware.requestState(ctx({ hasSchedule: true }));
      expect(state).toBeNull();
    });

    it("propagates adapter errors so VehicleManager can report them", async () => {
      // Middleware must NOT swallow adapter failures — otherwise transient
      // Tesla API outages silently return stale cache and never surface on
      // the dashboard as lastError.
      middleware.seedState(buildVehicleChargeState({ batteryLevel: 55 }));
      adapter.isOnline = true;

      time.tick(25 * 60 * 1000); // Force stale so we actually fetch
      adapter.getChargeState = () => Promise.reject(new Error("408 timeout"));

      await expect(middleware.requestState(ctx())).rejects.toThrow(
        "408 timeout",
      );
    });

    it("propagates online-check failures", async () => {
      middleware.seedState(buildVehicleChargeState());
      adapter.isVehicleOnline = () =>
        Promise.reject(new Error("503 Service Unavailable"));

      await expect(middleware.requestState(ctx())).rejects.toThrow(
        "503 Service Unavailable",
      );
    });

    it("refreshes immediately when car self-wakes (offline → online transition)", async () => {
      // Seed with car asleep + unplugged. While we have a fresh cache,
      // the car wakes itself (e.g. user plugs in). Without transition
      // detection the cache would stay stale until the freshness window
      // expires (up to 20 min idle), causing missed schedules.
      adapter.isOnline = false;
      await middleware.requestState(ctx());
      adapter.getChargeStateCalls = 0;
      adapter.isVehicleOnlineCalls = 0;

      // Wait past the online-check debounce (60s) so the next probe fires.
      time.tick(61_000);

      // Car self-wakes
      adapter.isOnline = true;
      adapter.state = buildVehicleChargeState({
        batteryLevel: 70,
        isPluggedIn: true,
      });

      const state = await middleware.requestState(ctx());
      // Probe ran, transition detected, fresh fetch happened
      expect(adapter.isVehicleOnlineCalls).toBe(1);
      expect(adapter.getChargeStateCalls).toBe(1);
      expect(state?.isPluggedIn).toBe(true);
      expect(state?.batteryLevel).toBe(70);
    });

    it("does not wake an unplugged vehicle even with schedule active", async () => {
      // Cached state says unplugged. shouldWake() should skip the wake —
      // Tesla self-wakes on plug-in, so the free probe catches that path.
      middleware.seedState(
        buildVehicleChargeState({
          isPluggedIn: false,
          batteryLevel: 50,
          chargeLimit: 80,
        }),
      );
      adapter.isOnline = false;

      await middleware.requestState(ctx({ hasSchedule: true }));

      expect(adapter.wakeVehicleCalls).toBe(0);
    });

    it("debounces /vehicles probe within the 60s window", async () => {
      // First call probes; second call within 60s reuses lastKnownOnline
      // and skips the adapter call.
      await middleware.requestState(ctx());
      expect(adapter.isVehicleOnlineCalls).toBe(1);

      time.tick(30_000); // 30s — within 60s debounce
      adapter.isVehicleOnlineCalls = 0;
      await middleware.requestState(ctx());
      expect(adapter.isVehicleOnlineCalls).toBe(0);

      time.tick(31_000); // Total 61s — past debounce
      await middleware.requestState(ctx());
      expect(adapter.isVehicleOnlineCalls).toBe(1);
    });

    it("forceRefresh bypasses the online-check debounce", async () => {
      await middleware.requestState(ctx());
      adapter.isVehicleOnlineCalls = 0;

      time.tick(10_000); // Within 60s debounce
      await middleware.requestState(ctx({ forceRefresh: true }));
      expect(adapter.isVehicleOnlineCalls).toBe(1);
    });

    it("returns cached state for the normal asleep-but-can't-wake path (not an error)", async () => {
      middleware.seedState(buildVehicleChargeState({ batteryLevel: 55 }));
      adapter.isOnline = false;
      // No solar, no schedule → shouldWake returns false.

      const state = await middleware.requestState(ctx());
      expect(state?.batteryLevel).toBe(55);
      expect(middleware.online).toBe(false);
    });

    it("wakes immediately when useful solar returns after an idle skip", async () => {
      // An idle request must not make old telemetry look freshly fetched.
      // Otherwise a solar opportunity arriving just after the 20-minute idle
      // boundary can be delayed by the 10-minute active-solar cache window.
      await middleware.requestState(ctx());
      adapter.isOnline = false;
      adapter.state = buildVehicleChargeState({
        isOnline: false,
        isPluggedIn: true,
        batteryLevel: 50,
        chargeLimit: 80,
      });

      time.tick(21 * 60 * 1000);
      await middleware.requestState(ctx());
      expect(adapter.wakeVehicleCalls).toBe(0);

      await middleware.requestState(ctx({ hasSolar: true }));
      expect(adapter.wakeVehicleCalls).toBe(1);
      expect(adapter.getChargeStateCalls).toBe(2);
    });

    it("refetches every 5 min while online + unplugged to catch plug-in", async () => {
      // First fetch: car online, cached unplugged. The 5-min staleness rule
      // exists because Tesla sleeps ~5-6 min after plug-in if not charging,
      // so we need a vehicle_data fetch inside that window or the plug-in
      // event is lost.
      adapter.state = buildVehicleChargeState({
        isOnline: true,
        isPluggedIn: false,
      });
      await middleware.requestState(ctx());
      adapter.getChargeStateCalls = 0;

      // 4 min later — within 5 min staleness window, no refetch.
      time.tick(4 * 60 * 1000);
      await middleware.requestState(ctx());
      expect(adapter.getChargeStateCalls).toBe(0);

      // Past the 5 min window — must refetch and catch the plug-in.
      time.tick(61 * 1000);
      adapter.state = buildVehicleChargeState({
        isOnline: true,
        isPluggedIn: true,
      });
      const state = await middleware.requestState(ctx());
      expect(adapter.getChargeStateCalls).toBe(1);
      expect(state?.isPluggedIn).toBe(true);
    });
  });

  describe("commands", () => {
    const commandCases: Array<
      [string, () => Promise<unknown>, () => number]
    > = [
      [
        "startCharging",
        () => middleware.startCharging(cc("test:start")),
        () => adapter.startChargingCalls,
      ],
      [
        "stopCharging",
        () => middleware.stopCharging(cc("test:stop")),
        () => adapter.stopChargingCalls,
      ],
      [
        "setChargeAmps",
        () => middleware.setChargeAmps(16, cc("test:amps")),
        () => adapter.setChargeAmpsCalls,
      ],
      [
        "setChargeLimit",
        () => middleware.setChargeLimit(90, cc("test:limit")),
        () => adapter.setChargeLimitCalls.length,
      ],
    ];
    commandCases.forEach(([label, run, getCalls]) => {
      it(`delegates ${label} to adapter when online`, async () => {
        await run();
        expect(getCalls()).toBe(1);
      });
    });

    it("performs a free online check before every command", async () => {
      await middleware.startCharging(cc("test:start"));
      expect(adapter.isVehicleOnlineCalls).toBe(1);
      expect(adapter.wakeVehicleCalls).toBe(0);
    });

    it("wakes vehicle before command when offline", async () => {
      adapter.isOnline = false;
      adapter.wakeResult = true;

      await middleware.startCharging(cc("user:start"));

      expect(adapter.isVehicleOnlineCalls).toBe(1);
      expect(adapter.wakeVehicleCalls).toBe(1);
      expect(adapter.startChargingCalls).toBe(1);
    });

    it("skips wake when online check reveals vehicle is awake", async () => {
      adapter.isOnline = true;

      await middleware.setChargeAmps(16, cc("user:amps"));

      expect(adapter.isVehicleOnlineCalls).toBe(1);
      expect(adapter.wakeVehicleCalls).toBe(0);
      expect(adapter.setChargeAmpsCalls).toBe(1);
    });

    it("throws when wake fails, without invoking the command", async () => {
      adapter.isOnline = false;
      adapter.wakeResult = false;

      await expect(middleware.stopCharging(cc("user:stop"))).rejects.toThrow(
        "wakeVehicle rejected",
      );

      expect(adapter.stopChargingCalls).toBe(0);
    });

    it("updates its cached charge limit after the adapter accepts it", async () => {
      await middleware.requestState(ctx());

      await middleware.setChargeLimit(90, cc("user:limit"));

      expect(adapter.setChargeLimitCalls).toEqual([90]);
      expect(middleware.getCachedState()?.chargeLimit).toBe(90);
    });

    it("skips online probe for commands within 30s confirmation", async () => {
      await middleware.requestState(ctx());
      adapter.isVehicleOnlineCalls = 0;

      const solarCtx = cc("controller:solar_tracking");
      time.tick(10_000);
      expect(await middleware.setChargeAmps(12, solarCtx)).toBe(true);
      time.tick(5_000);
      expect(await middleware.startCharging(solarCtx)).toBe(true);
      time.tick(5_000);
      expect(await middleware.stopCharging(solarCtx)).toBe(true);

      expect(adapter.isVehicleOnlineCalls).toBe(0);
      expect(adapter.setChargeAmpsCalls).toBe(1);
      expect(adapter.startChargingCalls).toBe(1);
      expect(adapter.stopChargingCalls).toBe(1);
    });

    it("re-checks online status once 30s window expires", async () => {
      await middleware.requestState(ctx());
      adapter.isVehicleOnlineCalls = 0;

      time.tick(30_000);
      await middleware.setChargeAmps(16, cc("controller:solar_tracking"));

      expect(adapter.isVehicleOnlineCalls).toBe(1);
      expect(adapter.setChargeAmpsCalls).toBe(1);
    });

    it("wakes and retries once if fast-path command throws", async () => {
      await middleware.requestState(ctx());
      adapter.isVehicleOnlineCalls = 0;

      time.tick(5_000);
      adapter.isOnline = false;
      adapter.wakeResult = true;

      let attempt = 0;
      adapter.setChargeAmps = () => {
        adapter.setChargeAmpsCalls++;
        attempt++;
        if (attempt === 1) {
          return Promise.reject(new Error("408 vehicle_unavailable"));
        }
        return Promise.resolve(true);
      };

      const ok = await middleware.setChargeAmps(
        14,
        cc("controller:solar_tracking"),
      );

      expect(ok).toBe(true);
      expect(adapter.isVehicleOnlineCalls).toBe(1);
      expect(adapter.wakeVehicleCalls).toBe(1);
      expect(adapter.setChargeAmpsCalls).toBe(2);
    });

    it("does not retry fast-path when command returns false", async () => {
      await middleware.requestState(ctx());
      adapter.isVehicleOnlineCalls = 0;
      adapter.getChargeStateCalls = 0;
      adapter.setChargeAmpsResult = false;

      time.tick(5_000);
      const ok = await middleware.setChargeAmps(
        14,
        cc("controller:solar_tracking"),
      );

      expect(ok).toBe(false);
      expect(adapter.isVehicleOnlineCalls).toBe(0);
      expect(adapter.setChargeAmpsCalls).toBe(1);
      expect(adapter.getChargeStateCalls).toBe(1);
    });
  });

  describe("online", () => {
    it("returns false initially", () => {
      expect(middleware.online).toBe(false);
    });

    it("returns true after successful fetch", async () => {
      await middleware.requestState(ctx());
      expect(middleware.online).toBe(true);
    });

    it("returns false after vehicle goes offline", async () => {
      await middleware.requestState(ctx());
      expect(middleware.online).toBe(true);

      adapter.isOnline = false;
      time.tick(21 * 60 * 1000); // Past idle staleness to trigger a fresh check
      await middleware.requestState(ctx());
      expect(middleware.online).toBe(false);
    });
  });

  describe("anti-overconsumption safeguards", () => {
    it("widens online+unplugged staleness to 20 min after two consecutive unplugged fetches so car can sleep", async () => {
      adapter.state = buildVehicleChargeState({
        isOnline: true,
        isPluggedIn: false,
      });
      // Fetch #1 (initial)
      await middleware.requestState(ctx({ hasSolar: true }));
      expect(adapter.getChargeStateCalls).toBe(1);

      // Fetch #2 after 5 min (still online + unplugged)
      time.tick(5 * 60 * 1000 + 1000);
      await middleware.requestState(ctx({ hasSolar: true }));
      expect(adapter.getChargeStateCalls).toBe(2);

      // 6 min and 15 min later: must NOT refetch so Tesla's ~15 min sleep timer can expire
      time.tick(6 * 60 * 1000);
      await middleware.requestState(ctx({ hasSolar: true }));
      expect(adapter.getChargeStateCalls).toBe(2);

      time.tick(9 * 60 * 1000); // 15 min since Fetch #2
      await middleware.requestState(ctx({ hasSolar: true }));
      expect(adapter.getChargeStateCalls).toBe(2);

      // Past 20 min since Fetch #2: refetches if still online
      time.tick(5 * 60 * 1000 + 1000);
      await middleware.requestState(ctx({ hasSolar: true }));
      expect(adapter.getChargeStateCalls).toBe(3);
    });

    it("opens 15-min circuit breaker and clears cached isCharging on 403 EXCEEDED_LIMIT", async () => {
      adapter.state = buildVehicleChargeState({
        isOnline: true,
        isPluggedIn: true,
        isCharging: true,
        chargeAmps: 16,
        chargePowerKw: 3.6,
      });
      await middleware.requestState(ctx());
      expect(middleware.getCachedState()?.isCharging).toBe(true);

      time.tick(61_000);
      adapter.isVehicleOnlineCalls = 0;
      adapter.isVehicleOnline = () => {
        adapter.isVehicleOnlineCalls++;
        const err = Object.assign(
          new Error("account disabled: EXCEEDED_LIMIT"),
          { statusCode: 403 },
        );
        return Promise.reject(err);
      };

      await expect(middleware.requestState(ctx())).rejects.toThrow(
        "EXCEEDED_LIMIT",
      );
      expect(adapter.isVehicleOnlineCalls).toBe(1);
      // Cached charging state cleared so controller does not issue endless stop commands
      expect(middleware.getCachedState()?.isCharging).toBe(false);

      // Subsequent 4s controller polls within 15 min make zero network calls
      for (let i = 0; i < 10; i++) {
        time.tick(4_000);
        await expect(middleware.requestState(ctx())).rejects.toThrow(
          "EXCEEDED_LIMIT",
        );
      }
      expect(adapter.isVehicleOnlineCalls).toBe(1);
    });

    it("debounces failed /vehicles online probes for 60s", async () => {
      middleware.seedState(buildVehicleChargeState());
      adapter.isVehicleOnlineCalls = 0;
      adapter.isVehicleOnline = () => {
        adapter.isVehicleOnlineCalls++;
        return Promise.reject(new Error("503 Service Unavailable"));
      };

      await expect(middleware.requestState(ctx())).rejects.toThrow(
        "503 Service Unavailable",
      );
      expect(adapter.isVehicleOnlineCalls).toBe(1);

      time.tick(4_000);
      await expect(middleware.requestState(ctx())).rejects.toThrow(
        "503 Service Unavailable",
      );
      expect(adapter.isVehicleOnlineCalls).toBe(1);

      time.tick(60_000);
      await expect(middleware.requestState(ctx())).rejects.toThrow(
        "503 Service Unavailable",
      );
      expect(adapter.isVehicleOnlineCalls).toBe(2);
    });

    it("does not wake an asleep vehicle for automatic controller stopCharging", async () => {
      middleware.seedState(
        buildVehicleChargeState({
          isOnline: false,
          isPluggedIn: true,
          isCharging: true,
          chargeAmps: 16,
          chargePowerKw: 3.6,
        }),
      );
      adapter.isOnline = false;

      const ok = await middleware.stopCharging(cc("controller:vacation:stop"));
      expect(ok).toBe(true);
      expect(adapter.wakeVehicleCalls).toBe(0);
      expect(adapter.stopChargingCalls).toBe(0);
      expect(middleware.getCachedState()?.isCharging).toBe(false);
    });

    it("marks cached state stopped when controller stopCharging receives 'vehicle is offline or asleep'", async () => {
      adapter.state = buildVehicleChargeState({
        isOnline: true,
        isPluggedIn: true,
        isCharging: true,
        chargeAmps: 16,
        chargePowerKw: 3.6,
      });
      await middleware.requestState(ctx());
      adapter.stopCharging = () => {
        adapter.stopChargingCalls++;
        const err = Object.assign(
          new Error("vehicle unavailable: vehicle is offline or asleep"),
          { statusCode: 500 },
        );
        return Promise.reject(err);
      };

      const ok = await middleware.stopCharging(cc("controller:vacation:stop"));
      expect(ok).toBe(true);
      expect(adapter.stopChargingCalls).toBe(1);
      expect(adapter.wakeVehicleCalls).toBe(0);
      expect(middleware.getCachedState()?.isCharging).toBe(false);
      expect(middleware.online).toBe(false);
    });

    it("respects 1-hour wake cooldown for automatic controller commands while allowing user wakes", async () => {
      adapter.isOnline = false;
      adapter.wakeResult = true;

      // First controller command wakes the car
      await middleware.startCharging(cc("controller:schedule:start"));
      expect(adapter.wakeVehicleCalls).toBe(1);

      // Car goes back to sleep 10 min later (within 60-min wake cooldown)
      time.tick(10 * 60 * 1000);
      adapter.isOnline = false;

      await expect(
        middleware.startCharging(cc("controller:schedule:start")),
      ).rejects.toThrow("Wake cooldown active");
      expect(adapter.wakeVehicleCalls).toBe(1);

      // User-initiated command still wakes immediately
      await middleware.startCharging(cc("user:start"));
      expect(adapter.wakeVehicleCalls).toBe(2);
    });

    it("opens 10-min circuit breaker without refetching vehicle_data on software_update_in_progress", async () => {
      adapter.state = buildVehicleChargeState({
        isOnline: true,
        isPluggedIn: true,
        isCharging: true,
        chargeAmps: 16,
        chargePowerKw: 3.6,
      });
      await middleware.requestState(ctx());
      adapter.isVehicleOnlineCalls = 0;
      adapter.getChargeStateCalls = 0;
      adapter.stopChargingCalls = 0;

      adapter.stopCharging = () => {
        adapter.stopChargingCalls++;
        const err = Object.assign(
          new Error(
            "Vehicle cannot execute charge_stop: car could not execute command: software_update_in_progress",
          ),
          { statusCode: 503 },
        );
        return Promise.reject(err);
      };

      await expect(
        middleware.stopCharging(cc("controller:battery_priority:stop")),
      ).rejects.toThrow("software_update_in_progress");
      expect(adapter.stopChargingCalls).toBe(1);
      expect(adapter.getChargeStateCalls).toBe(0);
      expect(adapter.isVehicleOnlineCalls).toBe(0);

      // Repeated 4s controller stop + state loops over 9 min make ZERO network calls
      for (let i = 0; i < 10; i++) {
        time.tick(4_000);
        await expect(middleware.requestState(ctx())).rejects.toThrow(
          "software_update_in_progress",
        );
        await expect(
          middleware.stopCharging(cc("controller:battery_priority:stop")),
        ).rejects.toThrow("software_update_in_progress");
      }
      expect(adapter.stopChargingCalls).toBe(1);
      expect(adapter.getChargeStateCalls).toBe(0);
      expect(adapter.isVehicleOnlineCalls).toBe(0);

      // After 10-minute backoff expires, probing resumes normally
      time.tick(10 * 60_000 + 1_000);
      await middleware.requestState(ctx());
      expect(adapter.isVehicleOnlineCalls).toBe(1);
    });
  });

  describe("Fleet Telemetry live charging bridge", () => {
    it("serves fresh pushed telemetry with zero REST polls and falls back automatically on silence or disconnect", async () => {
      middleware.seedState(
        buildVehicleChargeState({
          isOnline: false,
          isPluggedIn: false,
          isCharging: false,
          batteryLevel: 60,
          chargeLimit: 80,
          chargeAmps: 0,
          chargeAmpsMax: 32,
          chargerVoltage: 230,
          chargerPhases: 1,
        }),
      );

      // Car connects & streams live charging telemetry
      middleware.applyTelemetryUpdate({
        receivedAtMs: Date.now(),
        connected: true,
      });
      const pushed = middleware.applyTelemetryUpdate({
        receivedAtMs: Date.now(),
        detailedChargeState: "Charging",
        batteryLevel: 62,
        chargeLimit: 85,
        chargeAmpsActual: 14,
        chargeAmpsRequested: 16,
        chargerVoltage: 230,
        chargerPhases: 1,
        acChargingPowerKw: 3.22,
        minutesToFull: 90,
      });
      expect(pushed?.isOnline).toBe(true);
      expect(pushed?.isPluggedIn).toBe(true);
      expect(pushed?.isCharging).toBe(true);
      expect(pushed?.batteryLevel).toBe(62);
      expect(pushed?.chargeLimit).toBe(85);
      expect(pushed?.chargeAmps).toBe(16);
      expect(pushed?.chargeAmpsActual).toBe(14);
      expect(pushed?.chargePowerKw).toBe(3.22);
      expect(pushed?.minutesToFull).toBe(90);

      // Repeated controller requestState() calls make ZERO REST calls
      for (let i = 0; i < 5; i++) {
        time.tick(10_000);
        const s = await middleware.requestState(ctx({ hasSolar: true }));
        expect(s?.batteryLevel).toBe(62);
      }
      expect(adapter.isVehicleOnlineCalls).toBe(0);
      expect(adapter.getChargeStateCalls).toBe(0);

      // forceRefresh: true ALWAYS still performs a live REST fetch
      await middleware.requestState(ctx({ forceRefresh: true }));
      expect(adapter.getChargeStateCalls).toBe(1);

      // Re-stream telemetry, then simulate > 90s charging silence -> REST fallback triggers
      adapter.getChargeStateCalls = 0;
      adapter.isVehicleOnlineCalls = 0;
      middleware.applyTelemetryUpdate({
        receivedAtMs: Date.now(),
        detailedChargeState: "Charging",
        chargeAmpsActual: 15,
      });
      time.tick(95_000);
      await middleware.requestState(ctx({ hasSolar: true }));
      expect(adapter.getChargeStateCalls).toBe(1);
    });

    it("waits up to 15s for post-command telemetry confirmation before falling back to REST", async () => {
      middleware.seedState(
        buildVehicleChargeState({
          isOnline: true,
          isPluggedIn: true,
          isCharging: true,
          batteryLevel: 65,
          chargeLimit: 80,
          chargeAmps: 10,
          chargeAmpsMax: 32,
          chargerVoltage: 230,
          chargerPhases: 1,
        }),
      );
      middleware.applyTelemetryUpdate({
        receivedAtMs: Date.now(),
        detailedChargeState: "Charging",
        chargeAmpsActual: 10,
        chargeAmpsRequested: 10,
      });
      adapter.isVehicleOnlineCalls = 0;
      adapter.getChargeStateCalls = 0;

      // Issue setChargeAmps(14) -> fast-path command succeeds without REST online probe
      const ok = await middleware.setChargeAmps(
        14,
        cc("controller:solar_tracking:set-amps"),
      );
      expect(ok).toBe(true);
      expect(adapter.isVehicleOnlineCalls).toBe(0);

      // 4s later, still within 15s grace window -> ZERO REST poll
      time.tick(4_000);
      await middleware.requestState(ctx({ hasSolar: true }));
      expect(adapter.getChargeStateCalls).toBe(0);

      // Telemetry confirms 14A at +6s -> pending cleared, stays at ZERO REST polls
      time.tick(2_000);
      middleware.applyTelemetryUpdate({
        receivedAtMs: Date.now(),
        chargeAmpsActual: 14,
        chargeAmpsRequested: 14,
        acChargingPowerKw: 3.22,
      });
      time.tick(20_000);
      await middleware.requestState(ctx({ hasSolar: true }));
      expect(adapter.getChargeStateCalls).toBe(0);

      // Next command where telemetry goes silent for > 15s -> automatic REST fallback
      await middleware.setChargeAmps(
        12,
        cc("controller:solar_tracking:set-amps"),
      );
      time.tick(16_000);
      await middleware.requestState(ctx({ hasSolar: true }));
      expect(adapter.getChargeStateCalls).toBe(1);
    });

    it("requires core charging fields before synthesizing cold-boot state from telemetry", () => {
      // Location alone on cold boot must NOT fabricate a 0% battery / 0A state
      expect(
        middleware.applyTelemetryUpdate({
          receivedAtMs: Date.now(),
          latitude: 45.0001,
          longitude: 2.0001,
        }),
      ).toBeNull();
      expect(middleware.getCachedState()).toBeNull();

      // Once DetailedChargeState + BatteryLevel + ChargeLimitSoc arrive, baseline materializes
      middleware.applyTelemetryUpdate({
        receivedAtMs: Date.now(),
        detailedChargeState: "Stopped",
      });
      middleware.applyTelemetryUpdate({
        receivedAtMs: Date.now(),
        batteryLevel: 70,
      });
      const ready = middleware.applyTelemetryUpdate({
        receivedAtMs: Date.now(),
        chargeLimit: 80,
      });
      expect(ready?.isPluggedIn).toBe(true);
      expect(ready?.isCharging).toBe(false);
      expect(ready?.batteryLevel).toBe(70);
      expect(ready?.chargeLimit).toBe(80);
      expect(ready?.latitude).toBe(45.0001);
    });

    it("defers automatic charge_start without REST calls while Fleet Telemetry reports NoPower", async () => {
      middleware.seedState(
        buildVehicleChargeState({
          isOnline: true,
          isPluggedIn: true,
          isCharging: false,
          batteryLevel: 56,
          chargeLimit: 80,
          chargeAmps: 16,
          chargeAmpsMax: 32,
        }),
      );
      middleware.applyTelemetryUpdate({
        receivedAtMs: Date.now(),
        detailedChargeState: "NoPower",
      });
      adapter.startChargingCalls = 0;
      adapter.getChargeStateCalls = 0;
      adapter.isVehicleOnlineCalls = 0;

      let caught: unknown = null;
      try {
        await middleware.startCharging(cc("controller:schedule:start"));
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(Error);
      expect((caught as Error).message).toContain("no_power");
      expect(adapter.startChargingCalls).toBe(0);
      expect(adapter.getChargeStateCalls).toBe(0);
      expect(adapter.isVehicleOnlineCalls).toBe(0);

      // Once EVSE handshake finishes (Stopped), automatic startCharging proceeds
      middleware.applyTelemetryUpdate({
        receivedAtMs: Date.now() + 2_000,
        detailedChargeState: "Stopped",
      });
      const ok = await middleware.startCharging(
        cc("controller:schedule:start"),
      );
      expect(ok).toBe(true);
      expect(adapter.startChargingCalls).toBe(1);
    });
  });
});
