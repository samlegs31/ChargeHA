import { describe, it } from "@std/testing/bdd";
import { expect } from "@std/expect";
import { clearRecentLogs, getRecentLogs, Logger } from "../../lib/Logger.ts";
import type { AppDatabase } from "../../db/AppDatabase.ts";
import type { VehicleRow } from "../../db/types.ts";
import type { VehiclePluginRegistry } from "../../bootstrap/VehiclePluginRegistry.ts";
import type { VehicleManager } from "../VehicleManager.ts";
import { DoorBirdClient } from "./DoorBirdClient.ts";
import { GateAutomationService } from "./GateAutomationService.ts";

const VIN_FRIDAY = "5YJ3E1EA1PF000001";
const VIN_EDITH = "7SAYGDEE2PF000002";

// Synthetic coordinates preserving ~32-36 m gate-to-parking geometry:
const GATE_COORDS = { lat: 45.0, lng: 2.0 };
const PARKING_CENTER = { lat: 45.000167, lng: 1.999667 };
const FRIDAY_PARKING = { lat: 45.000175, lng: 1.999623 };
const EDITH_PARKING = { lat: 45.000195, lng: 1.999695 };

/** Offset latitude north by `metres` (1 deg lat ≈ 111_132 m). */
function offsetNorth(
  origin: { lat: number; lng: number },
  metres: number,
): { latitude: number; longitude: number } {
  return {
    latitude: origin.lat + metres / 111_132,
    longitude: origin.lng,
  };
}

function createFakeHarness(opts?: {
  dryRun?: boolean;
  initialPersistedState?: string | null;
  historicalGpsByVin?: Record<string, { latitude: number; longitude: number }>;
  gateCoords?: { lat: number; lng: number };
  parkingCoords?: { lat: number; lng: number };
  arriveRadiusM?: number;
  arriveAnticipationSeconds?: number;
  arriveMaxRadiusM?: number;
  awayRadiusM?: number;
}) {
  let currentTimeMs = Date.parse("2026-12-13T08:00:00.000Z");
  const pluginConfig = new Map<string, string>();
  if (opts?.initialPersistedState) {
    pluginConfig.set("runtime.gate_state_v1", opts.initialPersistedState);
  }

  const vehicles: VehicleRow[] = [
    {
      id: VIN_FRIDAY,
      name: "F.R.I.D.A.Y.",
      adapterType: "tesla",
      priority: 1,
      config: "{}",
      mode: "vacation",
      homeChargingSource: "chargehq",
      createdAt: "2026-08-11 17:44:01",
      updatedAt: "2026-12-11 13:05:55",
    },
    {
      id: VIN_EDITH,
      name: "E.D.I.T.H.",
      adapterType: "tesla",
      priority: 2,
      config: "{}",
      mode: "vacation",
      homeChargingSource: "solarweb",
      createdAt: "2026-08-19 10:38:16",
      updatedAt: "2026-09-05 09:20:42",
    },
  ];

  const db = {
    getConfig: (key: string) => {
      if (key === "home_latitude") {
        return Promise.resolve(String(GATE_COORDS.lat));
      }
      if (key === "home_longitude") {
        return Promise.resolve(String(GATE_COORDS.lng));
      }
      return Promise.resolve(null);
    },
    getPluginConfig: (key: string) =>
      Promise.resolve(pluginConfig.get(key) ?? null),
    setPluginConfig: (key: string, value: string) => {
      pluginConfig.set(key, value);
      return Promise.resolve();
    },
    getVehicles: () => Promise.resolve(vehicles),
    getDriver: () => {
      throw new Error("No raw SQLite driver in fake harness");
    },
  } as unknown as AppDatabase;

  const historicalGps = opts?.historicalGpsByVin ?? {
    [VIN_FRIDAY]: { latitude: GATE_COORDS.lat, longitude: GATE_COORDS.lng },
  };

  const telemetryForwarded: Array<{ vin: string; update: unknown }> = [];
  const vehicleManager = {
    getState: (id: string) => {
      const gps = historicalGps[id];
      if (!gps) return Promise.resolve(null);
      return Promise.resolve({
        vehicleId: id,
        latitude: gps.latitude,
        longitude: gps.longitude,
      });
    },
    ingestTelemetryUpdate: (vin: string, update: unknown) => {
      telemetryForwarded.push({ vin, update });
      return Promise.resolve(null);
    },
  } as unknown as VehicleManager;

  const syncedSpecs: unknown[] = [];
  const vehicleRegistry = {
    getAll: () => [{
      syncFleetTelemetry: (spec: unknown) => {
        syncedSpecs.push(spec);
        return Promise.resolve([]);
      },
    }],
  } as unknown as VehiclePluginRegistry;

  let doorBirdOpenCalls = 0;
  const doorBirdClient = new DoorBirdClient(
    {
      host: "192.168.1.50",
      user: "doorbird0001",
      password: "test-secret-password",
      relay: "1",
      timeoutMs: 3000,
    },
    () => {
      doorBirdOpenCalls++;
      return Promise.resolve(
        Response.json({ BHA: { RETURNCODE: "1" } }, { status: 200 }),
      );
    },
  );

  const logger = new Logger("GateTest", "info");
  const buildService = (dryRunOverride?: boolean) =>
    new GateAutomationService(
      db,
      vehicleManager,
      vehicleRegistry,
      doorBirdClient,
      logger,
      {
        dryRun: dryRunOverride ?? opts?.dryRun ?? false,
        homeRadiusM: 35,
        arriveRadiusM: opts?.arriveRadiusM ?? 70,
        arriveAnticipationSeconds: opts?.arriveAnticipationSeconds ?? 12,
        arriveMaxRadiusM: opts?.arriveMaxRadiusM ?? 165,
        awayRadiusM: opts?.awayRadiusM ?? 250,
        arriveMinSpeedKmh: 3,
        cooldownSeconds: 90,
        gateCoordsOverride: opts?.gateCoords ?? GATE_COORDS,
        parkingCoordsOverride: opts?.parkingCoords ?? opts?.gateCoords ??
          GATE_COORDS,
        mqttEnabled: false,
        now: () => currentTimeMs,
      },
    );

  return {
    service: buildService(),
    rebuildService: buildService,
    getDoorBirdCalls: () => doorBirdOpenCalls,
    getPersistedJson: () => pluginConfig.get("runtime.gate_state_v1") ?? null,
    getTelemetryForwarded: () => telemetryForwarded,
    getSyncedSpecs: () => syncedSpecs,
    advanceSeconds: (sec: number) => {
      currentTimeMs += sec * 1000;
      return currentTimeMs;
    },
    nowMs: () => currentTimeMs,
  };
}

describe("GateAutomationService state machine & safety invariants", () => {
  it("1. Réveil voiture en P à la maison -> aucune ouverture", async () => {
    const h = createFakeHarness({ dryRun: false });
    await h.service.initFromDatabase();

    // Car wakes up from Tesla app / door / trunk open while parked at home (10 m)
    const loc10m = offsetNorth(GATE_COORDS, 10);
    await h.service.handleSignal({
      type: "connectivity",
      vin: VIN_FRIDAY,
      connected: true,
      receivedAtMs: h.nowMs(),
    });
    await h.service.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...loc10m,
      receivedAtMs: h.advanceSeconds(1),
    });
    // Transient invalid gear during ECU wakeup followed by Value_Invalid (Drive Rail off = parked)
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: null,
      raw: "ShiftStateInvalid",
      receivedAtMs: h.advanceSeconds(1),
    });
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: null,
      raw: null,
      receivedAtMs: h.advanceSeconds(1),
    });
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "P",
      raw: "ShiftStateP",
      receivedAtMs: h.advanceSeconds(1),
    });
    await h.service.handleSignal({
      type: "speed",
      vin: VIN_FRIDAY,
      speedKmh: 0,
      speedMph: 0,
      receivedAtMs: h.advanceSeconds(1),
    });
    // Repeated P reports (door/trunk/app refresh)
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "P",
      raw: "ShiftStateP",
      receivedAtMs: h.advanceSeconds(10),
    });

    expect(h.getDoorBirdCalls()).toBe(0);
    const status = await h.service.getStatus();
    expect(status.lastTrigger).toBeNull();
    expect(status.vehicles[0].state).toBe("HOME_PARKED");
    expect(status.vehicles[0].atHome).toBe(true);
  });

  it("2. Passage P -> R puis P -> D à la maison (+ 2e véhicule) -> 1 seule ouverture (cooldown global 90s respecté)", async () => {
    const h = createFakeHarness({
      dryRun: false,
      historicalGpsByVin: {
        [VIN_FRIDAY]: { latitude: GATE_COORDS.lat, longitude: GATE_COORDS.lng },
        [VIN_EDITH]: { latitude: GATE_COORDS.lat, longitude: GATE_COORDS.lng },
      },
    });
    await h.service.initFromDatabase();

    const homePos = offsetNorth(GATE_COORDS, 8);
    // Both cars awake in P at home
    for (const vin of [VIN_FRIDAY, VIN_EDITH]) {
      await h.service.handleSignal({
        type: "location",
        vin,
        ...homePos,
        receivedAtMs: h.nowMs(),
      });
      await h.service.handleSignal({
        type: "gear",
        vin,
        gear: "P",
        raw: "ShiftStateP",
        receivedAtMs: h.nowMs(),
      });
    }
    expect(h.getDoorBirdCalls()).toBe(0);

    // F.R.I.D.A.Y. shifts P -> R to back out -> NO opening in Reverse!
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "R",
      raw: "ShiftStateR",
      receivedAtMs: h.advanceSeconds(5),
    });
    expect(h.getDoorBirdCalls()).toBe(0);

    // 8s later: F.R.I.D.A.Y. shifts R -> D to leave -> 1st opening!
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "D",
      raw: "ShiftStateD",
      receivedAtMs: h.advanceSeconds(8),
    });
    expect(h.getDoorBirdCalls()).toBe(1);

    // 3s later: F.R.I.D.A.Y. shifts D -> P -> D during driveway maneuver -> NO 2nd opening!
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "P",
      raw: "ShiftStateP",
      receivedAtMs: h.advanceSeconds(3),
    });
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "D",
      raw: "ShiftStateD",
      receivedAtMs: h.advanceSeconds(3),
    });
    expect(h.getDoorBirdCalls()).toBe(1);

    // 15s later (still inside 90s global cooldown): E.D.I.T.H. ALSO shifts P -> D -> ignored by global cooldown!
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_EDITH,
      gear: "D",
      raw: "ShiftStateD",
      receivedAtMs: h.advanceSeconds(15),
    });
    expect(h.getDoorBirdCalls()).toBe(1);

    // Manual button pressed during cooldown -> also blocked!
    const manualDuringCooldown = await h.service.openManual();
    expect(manualDuringCooldown.triggered).toBe(false);
    expect(manualDuringCooldown.ignoredReason).toBe("cooldown");
    expect(h.getDoorBirdCalls()).toBe(1);
  });

  it("3. Drift GPS à la maison (10 m -> 80 m -> 20 m) -> aucune ouverture", async () => {
    const h = createFakeHarness({ dryRun: false });
    await h.service.initFromDatabase();

    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "P",
      raw: "P",
      receivedAtMs: h.nowMs(),
    });

    for (const metres of [10, 80, 140, 80, 20, 10]) {
      await h.service.handleSignal({
        type: "location",
        vin: VIN_FRIDAY,
        ...offsetNorth(GATE_COORDS, metres),
        receivedAtMs: h.advanceSeconds(15),
      });
    }

    expect(h.getDoorBirdCalls()).toBe(0);
    const status = await h.service.getStatus();
    expect(status.vehicles[0].state).toBe("HOME_PARKED");
  });

  it("4. Trajet complet (départ > 300 m puis retour < 70 m en roulant) -> 1 ouverture au départ, 1 ouverture à l'arrivée", async () => {
    const h = createFakeHarness({ dryRun: false });
    await h.service.initFromDatabase();

    // Start parked in P at 10 m
    await h.service.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...offsetNorth(GATE_COORDS, 10),
      receivedAtMs: h.nowMs(),
    });
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "P",
      raw: "ShiftStateP",
      receivedAtMs: h.advanceSeconds(1),
    });
    expect(h.getDoorBirdCalls()).toBe(0);

    // 1) Departure: P -> D at 10 m -> 1st opening!
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "D",
      raw: "ShiftStateD",
      receivedAtMs: h.advanceSeconds(2),
    });
    expect(h.getDoorBirdCalls()).toBe(1);
    expect((await h.service.getStatus()).lastTrigger?.reason).toBe("departure");
    expect((await h.service.getStatus()).vehicles[0].state).toBe("LEAVING");

    // 2) Drive away > 300 m (> 250 m threshold) -> transitions to AWAY, no extra opening
    await h.service.handleSignal({
      type: "speed",
      vin: VIN_FRIDAY,
      speedKmh: 45,
      speedMph: 28,
      receivedAtMs: h.advanceSeconds(30),
    });
    await h.service.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...offsetNorth(GATE_COORDS, 320),
      receivedAtMs: h.advanceSeconds(10),
    });
    expect(h.getDoorBirdCalls()).toBe(1);
    expect((await h.service.getStatus()).vehicles[0].state).toBe("AWAY");
    expect((await h.service.getStatus()).vehicles[0].atHome).toBe(false);

    // Trip lasts 10 minutes (cooldown well expired)
    h.advanceSeconds(600);

    // 3) Approaching home: 120 m (still > 70 m) -> still AWAY, no opening yet
    await h.service.handleSignal({
      type: "speed",
      vin: VIN_FRIDAY,
      speedKmh: 22,
      speedMph: 13.7,
      receivedAtMs: h.advanceSeconds(2),
    });
    await h.service.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...offsetNorth(GATE_COORDS, 120),
      receivedAtMs: h.advanceSeconds(2),
    });
    expect(h.getDoorBirdCalls()).toBe(1);

    // 4) Enters arrival zone (< 70 m, at 55 m) while moving in D at 18 km/h -> 2nd opening!
    await h.service.handleSignal({
      type: "speed",
      vin: VIN_FRIDAY,
      speedKmh: 18,
      speedMph: 11.2,
      receivedAtMs: h.advanceSeconds(4),
    });
    await h.service.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...offsetNorth(GATE_COORDS, 55),
      receivedAtMs: h.advanceSeconds(1),
    });
    expect(h.getDoorBirdCalls()).toBe(2);
    expect((await h.service.getStatus()).lastTrigger?.reason).toBe("arrival");
    expect((await h.service.getStatus()).vehicles[0].state).toBe("ARRIVING");

    // GPS oscillation around 70 m border (55 m -> 75 m -> 40 m -> 10 m) -> NO 3rd opening!
    for (const d of [75, 40, 10]) {
      await h.service.handleSignal({
        type: "location",
        vin: VIN_FRIDAY,
        ...offsetNorth(GATE_COORDS, d),
        receivedAtMs: h.advanceSeconds(3),
      });
    }
    expect(h.getDoorBirdCalls()).toBe(2);

    // 5) Parks in driveway (Gear -> P) -> returns cleanly to HOME_PARKED, zero opening
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "P",
      raw: "ShiftStateP",
      receivedAtMs: h.advanceSeconds(5),
    });
    expect(h.getDoorBirdCalls()).toBe(2);
    expect((await h.service.getStatus()).vehicles[0].state).toBe("HOME_PARKED");
  });

  it("5. Redémarrage du service voiture garée -> aucune ouverture (puis départ réel fonctionnel)", async () => {
    const h = createFakeHarness({ dryRun: false });
    await h.service.initFromDatabase();

    // Car is parked at home in P
    await h.service.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...offsetNorth(GATE_COORDS, 5),
      receivedAtMs: h.nowMs(),
    });
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "P",
      raw: "ShiftStateP",
      receivedAtMs: h.advanceSeconds(1),
    });
    expect(h.getDoorBirdCalls()).toBe(0);
    expect(h.getPersistedJson()).not.toBeNull();

    // Simulate Docker container / Pi restart: construct brand new GateAutomationService from SQLite
    const restartedService = h.rebuildService(false);
    await restartedService.initFromDatabase();
    expect(h.getDoorBirdCalls()).toBe(0);

    // Car reconnects to telemetry after restart while still parked in P
    await restartedService.handleSignal({
      type: "connectivity",
      vin: VIN_FRIDAY,
      connected: true,
      receivedAtMs: h.advanceSeconds(60),
    });
    await restartedService.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...offsetNorth(GATE_COORDS, 6),
      receivedAtMs: h.advanceSeconds(1),
    });
    await restartedService.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "P",
      raw: "ShiftStateP",
      receivedAtMs: h.advanceSeconds(1),
    });
    expect(h.getDoorBirdCalls()).toBe(0);

    // Driver shifts P -> R to back out -> stays closed in Reverse!
    await restartedService.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "R",
      raw: "ShiftStateR",
      receivedAtMs: h.advanceSeconds(30),
    });
    expect(h.getDoorBirdCalls()).toBe(0);

    // Then shifts R -> D to leave -> opens properly once!
    await restartedService.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "D",
      raw: "ShiftStateD",
      receivedAtMs: h.advanceSeconds(5),
    });
    expect(h.getDoorBirdCalls()).toBe(1);
  });

  it("6. Géométrie portail + parkings (~32-36 m du portail) + mode DRY-RUN", async () => {
    clearRecentLogs();
    const h = createFakeHarness({
      dryRun: true, // Default DRY-RUN mode
      gateCoords: GATE_COORDS,
      parkingCoords: PARKING_CENTER,
      historicalGpsByVin: {
        [VIN_FRIDAY]: {
          latitude: FRIDAY_PARKING.lat,
          longitude: FRIDAY_PARKING.lng,
        },
        [VIN_EDITH]: {
          latitude: EDITH_PARKING.lat,
          longitude: EDITH_PARKING.lng,
        },
      },
    });
    await h.service.initFromDatabase();

    // F.R.I.D.A.Y. is at her exact real GPS spot (36.1 m from gate, 3.7 m from parking center)
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "P",
      raw: "ShiftStateP",
      receivedAtMs: h.nowMs(),
    });
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "R",
      raw: "ShiftStateR",
      receivedAtMs: h.advanceSeconds(2),
    });
    expect(
      getRecentLogs(50).some((l) =>
        l.includes(
          "[DRY-RUN] Ouverture portail déclenchée par F.R.I.D.A.Y. (départ)",
        )
      ),
    ).toBe(false);

    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "D",
      raw: "ShiftStateD",
      receivedAtMs: h.advanceSeconds(4),
    });

    // DRY-RUN: zero HTTP call to DoorBird, exact required log line emitted!
    expect(h.getDoorBirdCalls()).toBe(0);
    const logs = getRecentLogs(50);
    expect(
      logs.some((l) =>
        l.includes(
          "[DRY-RUN] Ouverture portail déclenchée par F.R.I.D.A.Y. (départ)",
        )
      ),
    ).toBe(true);

    // After 100s (> 90s cooldown), E.D.I.T.H. leaves from her exact spot (32.8 m from gate, 3.8 m from parking center)
    h.advanceSeconds(100);
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_EDITH,
      gear: "P",
      raw: "ShiftStateP",
      receivedAtMs: h.nowMs(),
    });
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_EDITH,
      gear: "D",
      raw: "ShiftStateD",
      receivedAtMs: h.advanceSeconds(2),
    });

    expect(h.getDoorBirdCalls()).toBe(0);
    const logsAfterEdith = getRecentLogs(50);
    expect(
      logsAfterEdith.some((l) =>
        l.includes(
          "[DRY-RUN] Ouverture portail déclenchée par E.D.I.T.H. (départ)",
        )
      ),
    ).toBe(true);
  });

  it("7. Départ annulé (D -> P -> veille > 2 min -> R -> D) -> réinitialise et ouvre au nouveau départ", async () => {
    const h = createFakeHarness({ dryRun: false });
    await h.service.initFromDatabase();

    const homePos = offsetNorth(GATE_COORDS, 8);
    await h.service.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...homePos,
      receivedAtMs: h.nowMs(),
    });
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "P",
      raw: "ShiftStateP",
      receivedAtMs: h.advanceSeconds(1),
    });

    // 1st departure: P -> D opens gate and enters LEAVING
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "D",
      raw: "ShiftStateD",
      receivedAtMs: h.advanceSeconds(2),
    });
    expect(h.getDoorBirdCalls()).toBe(1);
    expect((await h.service.getStatus()).vehicles[0].state).toBe("LEAVING");

    // Driver aborts departure, returns to Park in driveway, and car sleeps
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "P",
      raw: "ShiftStateP",
      receivedAtMs: h.advanceSeconds(10),
    });

    // 30 minutes later (no location/speed packet while asleep), shifts P -> R -> D
    h.advanceSeconds(1800);
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "R",
      raw: "ShiftStateR",
      receivedAtMs: h.nowMs(),
    });
    expect(h.getDoorBirdCalls()).toBe(1);
    expect((await h.service.getStatus()).vehicles[0].state).toBe("HOME_PARKED");

    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "D",
      raw: "ShiftStateD",
      receivedAtMs: h.advanceSeconds(5),
    });
    expect(h.getDoorBirdCalls()).toBe(2);
    expect((await h.service.getStatus()).vehicles[0].state).toBe("LEAVING");
  });

  it("8. Transfère la télémétrie charge/location/connectivity vers VehicleManager sans ouvrir le portail", async () => {
    const h = createFakeHarness({ dryRun: false });
    await h.service.initFromDatabase();

    await h.service.handleSignal({
      type: "charging",
      vin: VIN_FRIDAY,
      field: "DetailedChargeState",
      update: { detailedChargeState: "Charging" },
      receivedAtMs: h.nowMs(),
    });
    await h.service.handleSignal({
      type: "charging",
      vin: VIN_FRIDAY,
      field: "ChargeAmps",
      update: { chargeAmpsActual: 14 },
      receivedAtMs: h.advanceSeconds(2),
    });

    expect(h.getDoorBirdCalls()).toBe(0);
    expect(h.getTelemetryForwarded()).toHaveLength(2);
    expect(h.getTelemetryForwarded()[0]).toMatchObject({
      vin: VIN_FRIDAY,
      update: { detailedChargeState: "Charging" },
    });
    expect(h.getTelemetryForwarded()[1]).toMatchObject({
      vin: VIN_FRIDAY,
      update: { chargeAmpsActual: 14 },
    });
  });

  it("9. syncFleetTelemetry s'abonne aux 3 champs portail + 12 champs charge solaire", async () => {
    const synced: unknown[] = [];
    const svc = new GateAutomationService(
      {
        getConfig: () => Promise.resolve(null),
        getPluginConfig: () => Promise.resolve(null),
        setPluginConfig: () => Promise.resolve(),
        getVehicles: () => Promise.resolve([]),
      } as unknown as AppDatabase,
      {} as unknown as VehicleManager,
      {
        getAll: () => [{
          syncFleetTelemetry: (spec: unknown) => {
            synced.push(spec);
            return Promise.resolve([]);
          },
        }],
      } as unknown as VehiclePluginRegistry,
      new DoorBirdClient({
        host: "",
        user: "",
        password: "",
        relay: "1",
        timeoutMs: 3000,
      }),
      new Logger("GateTest", "error"),
      {
        telemetryPublicHost: "chargeha.example.ts.net",
        telemetryPublicPort: 8443,
        telemetryCaPem:
          "-----BEGIN CERTIFICATE-----\nFAKE\n-----END CERTIFICATE-----",
      },
    );
    await svc.syncFleetTelemetry();
    const spec = synced[0] as { fields: Record<string, unknown> };
    expect(Object.keys(spec.fields).sort()).toEqual([
      "ACChargingEnergyIn",
      "ACChargingPower",
      "BatteryLevel",
      "ChargeAmps",
      "ChargeCurrentRequest",
      "ChargeCurrentRequestMax",
      "ChargeLimitSoc",
      "ChargePortDoorOpen",
      "ChargerPhases",
      "ChargerVoltage",
      "DetailedChargeState",
      "Gear",
      "Location",
      "TimeToFullCharge",
      "VehicleSpeed",
    ]);
    expect(
      (spec.fields.Location as { interval_seconds: number }).interval_seconds,
    ).toBe(1);
  });

  it("10. Anticipation adaptative à la vitesse (ETA 12s, zone étendue 100..165 m avec approche stricte)", async () => {
    const h = createFakeHarness({
      dryRun: false,
      arriveRadiusM: 100,
      arriveAnticipationSeconds: 12,
      arriveMaxRadiusM: 165,
      awayRadiusM: 250,
    });
    await h.service.initFromDatabase();

    // F.R.I.D.A.Y. is AWAY (> 250 m)
    await h.service.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...offsetNorth(GATE_COORDS, 320),
      receivedAtMs: h.nowMs(),
    });
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_FRIDAY,
      gear: "D",
      raw: "ShiftStateD",
      receivedAtMs: h.advanceSeconds(1),
    });
    expect((await h.service.getStatus()).vehicles[0].state).toBe("AWAY");

    // Moving at 45 km/h (12.5 m/s) -> effective radius = 150 m (clamped within 100..165 m).
    await h.service.handleSignal({
      type: "speed",
      vin: VIN_FRIDAY,
      speedKmh: 45,
      speedMph: 28,
      receivedAtMs: h.advanceSeconds(10),
    });

    // At 180 m (> 150 m) -> still AWAY, no opening
    await h.service.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...offsetNorth(GATE_COORDS, 180),
      receivedAtMs: h.advanceSeconds(1),
    });
    expect(h.getDoorBirdCalls()).toBe(0);

    // Approaches 180 m -> 145 m (delta = +35 m >= 2 m, <= 150 m) -> opens early!
    await h.service.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...offsetNorth(GATE_COORDS, 145),
      receivedAtMs: h.advanceSeconds(3),
    });
    expect(h.getDoorBirdCalls()).toBe(1);
    const statusAfterFriday = await h.service.getStatus();
    expect(statusAfterFriday.lastTrigger?.reason).toBe("arrival");
    expect(statusAfterFriday.lastTrigger?.distanceM).toBeGreaterThanOrEqual(
      140,
    );
    expect(statusAfterFriday.lastTrigger?.speedKmh).toBe(45);
    expect(statusAfterFriday.vehicles[0].state).toBe("ARRIVING");

    // Advance past cooldown (120s) and test receding rejection in extended zone (101..165 m) on E.D.I.T.H.
    h.advanceSeconds(120);
    await h.service.handleSignal({
      type: "location",
      vin: VIN_EDITH,
      ...offsetNorth(GATE_COORDS, 310),
      receivedAtMs: h.nowMs(),
    });
    await h.service.handleSignal({
      type: "gear",
      vin: VIN_EDITH,
      gear: "D",
      raw: "ShiftStateD",
      receivedAtMs: h.advanceSeconds(1),
    });
    // Jump to 135 m while speed is 0 -> still AWAY (not moving yet)
    await h.service.handleSignal({
      type: "speed",
      vin: VIN_EDITH,
      speedKmh: 0,
      speedMph: 0,
      receivedAtMs: h.advanceSeconds(1),
    });
    await h.service.handleSignal({
      type: "location",
      vin: VIN_EDITH,
      ...offsetNorth(GATE_COORDS, 135),
      receivedAtMs: h.advanceSeconds(1),
    });
    expect(h.getDoorBirdCalls()).toBe(1);

    // Now accelerate to 48 km/h (effective radius = 160 m) while RECEDING (135 m -> 145 m) -> MUST NOT open!
    await h.service.handleSignal({
      type: "speed",
      vin: VIN_EDITH,
      speedKmh: 48,
      speedMph: 29.8,
      receivedAtMs: h.advanceSeconds(1),
    });
    await h.service.handleSignal({
      type: "location",
      vin: VIN_EDITH,
      ...offsetNorth(GATE_COORDS, 145),
      receivedAtMs: h.advanceSeconds(1),
    });
    expect(h.getDoorBirdCalls()).toBe(1);

    // Now actually approaching (145 m -> 132 m, delta = +13 m >= 2 m) -> opens!
    await h.service.handleSignal({
      type: "location",
      vin: VIN_EDITH,
      ...offsetNorth(GATE_COORDS, 132),
      receivedAtMs: h.advanceSeconds(1),
    });
    expect(h.getDoorBirdCalls()).toBe(2);
  });

  it("11. Historique recentTriggers persisté au redémarrage et plafonné à 20 entrées", async () => {
    const h = createFakeHarness({ dryRun: false });
    await h.service.initFromDatabase();

    // Trigger 23 manual openings spaced beyond cooldown
    for (let i = 0; i < 23; i++) {
      h.advanceSeconds(100);
      await h.service.openManual();
    }

    const beforeRestart = await h.service.getStatus();
    expect(beforeRestart.recentTriggers).toHaveLength(20);
    expect(beforeRestart.recentTriggers[0].timestamp).toBe(
      beforeRestart.lastTrigger?.timestamp,
    );
    expect(beforeRestart.recentTriggers[0].durationMs).toBeGreaterThanOrEqual(
      0,
    );

    // Restart service from persisted SQLite JSON -> recentTriggers restored intact
    const restarted = h.rebuildService(false);
    await restarted.initFromDatabase();
    const afterRestart = await restarted.getStatus();
    expect(afterRestart.recentTriggers).toHaveLength(20);
    expect(afterRestart.recentTriggers[0].timestamp).toBe(
      beforeRestart.lastTrigger?.timestamp,
    );
  });

  it("12. Throttle les écritures SQLite sur les paquets GPS 1 Hz stationnaires à la maison", async () => {
    const h = createFakeHarness({ dryRun: true });
    await h.service.initFromDatabase();
    const initialJson = h.getPersistedJson();

    // Send 10 stationary 1 Hz GPS fixes at the gate/parking (HOME_PARKED)
    for (let i = 0; i < 10; i++) {
      await h.service.handleSignal({
        type: "location",
        vin: VIN_FRIDAY,
        ...offsetNorth(GATE_COORDS, i % 2 === 0 ? 1 : 2),
        receivedAtMs: h.advanceSeconds(1),
      });
    }
    // First fix seeds lastPersistedCoords; subsequent 9 stationary 1 Hz fixes
    // within 30s / <5m must NOT rewrite runtime.gate_state_v1 every second.
    const afterFirstBurst = h.getPersistedJson();
    expect(afterFirstBurst).not.toBe(initialJson);
    const parsed1 = JSON.parse(afterFirstBurst!);
    const firstPersistedSignalAt = parsed1.vehicles[VIN_FRIDAY].lastSignalAt;

    // 10 more stationary fixes 1s apart -> persisted lastSignalAt stays frozen
    for (let i = 0; i < 10; i++) {
      await h.service.handleSignal({
        type: "location",
        vin: VIN_FRIDAY,
        ...offsetNorth(GATE_COORDS, 1.5),
        receivedAtMs: h.advanceSeconds(1),
      });
    }
    const parsed2 = JSON.parse(h.getPersistedJson()!);
    expect(parsed2.vehicles[VIN_FRIDAY].lastSignalAt).toBe(
      firstPersistedSignalAt,
    );

    // State transition (HOME_PARKED -> AWAY > 250m) persists immediately
    await h.service.handleSignal({
      type: "location",
      vin: VIN_FRIDAY,
      ...offsetNorth(GATE_COORDS, 300),
      receivedAtMs: h.advanceSeconds(1),
    });
    const parsed3 = JSON.parse(h.getPersistedJson()!);
    expect(parsed3.vehicles[VIN_FRIDAY].state).toBe("AWAY");
  });
});
