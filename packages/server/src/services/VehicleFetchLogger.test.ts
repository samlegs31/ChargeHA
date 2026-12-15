import { beforeEach, describe, it } from "@std/testing/bdd";
import { expect } from "@std/expect";
import { TypedEventEmitter } from "./TypedEventEmitter.ts";
import { VehicleFetchLogger } from "./VehicleFetchLogger.ts";
import type { AppDatabase } from "../db/AppDatabase.ts";
import type { VehicleChargeState } from "@chargeha/shared";
import { throwingMock } from "../test-helpers/throwingMock.ts";
import { MockDb } from "../test-helpers/MockDb.ts";
import { CapturingLogger } from "../test-helpers/CapturingLogger.ts";

describe("VehicleFetchLogger", () => {
  const sampleState: VehicleChargeState = {
    vehicleId: "VIN1",
    vehicleName: "Tesla",
    batteryLevel: 42,
    chargeLimit: 80,
    isCharging: true,
    isPluggedIn: true,
    isOnline: true,
    chargeAmps: 16,
    chargeAmpsMax: 32,
    chargeAmpsMin: 5,
    chargePowerKw: 11,
    chargerVoltage: 240,
    chargerPhases: 3,
    energyAddedKwh: 4.2,
    minutesToFull: 90,
    chargePortOpen: true,
    lastUpdated: "2026-04-24T00:00:00.000Z",
    latitude: -33.8688,
    longitude: 151.2093,
    isHome: true,
  };

  let eventEmitter: TypedEventEmitter;
  let db: MockDb;
  let logger: CapturingLogger;

  beforeEach(() => {
    eventEmitter = new TypedEventEmitter();
    db = new MockDb();
    logger = new CapturingLogger("VehicleFetchLogger", "error");
    const dbMock = throwingMock<AppDatabase>("AppDatabase", {
      insertVehiclePollLog: (input) => db.insertVehiclePollLog(input),
    });
    // Constructed for its side effect (subscribes to eventEmitter).
    new VehicleFetchLogger(dbMock, eventEmitter, logger);
  });

  it("writes a poll log row on vehicle_update", () => {
    eventEmitter.emit("vehicle_update", sampleState);

    expect(db.inserts).toHaveLength(1);
    expect(db.inserts[0]).toEqual({
      vehicleId: "VIN1",
      vehicleName: "Tesla",
      isOnline: true,
      isPluggedIn: true,
      isCharging: true,
      batteryLevel: 42,
      chargeLimit: 80,
      chargeAmps: 16,
      chargeAmpsMax: 32,
      chargePowerKw: 11,
      chargerVoltage: 240,
      energyAddedKwh: 4.2,
      minutesToFull: 90,
      isHome: true,
    });
  });

  it("writes one row per emitted update", () => {
    eventEmitter.emit("vehicle_update", sampleState);
    eventEmitter.emit("vehicle_update", { ...sampleState, batteryLevel: 50 });
    eventEmitter.emit("vehicle_update", { ...sampleState, batteryLevel: 55 });

    expect(db.inserts).toHaveLength(3);
    expect(db.inserts.map((r) => r.batteryLevel)).toEqual([42, 50, 55]);
  });

  it("logs an error when the insert rejects, without throwing", async () => {
    db.shouldReject = true;

    eventEmitter.emit("vehicle_update", sampleState);

    // Allow the rejected insert promise to settle.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(logger.errors).toHaveLength(1);
    expect(logger.errors[0].msg).toContain("Tesla");
  });

  it("ignores non vehicle_update events", () => {
    eventEmitter.emit("energy_poll_success", {});
    eventEmitter.emit("vehicle_plug_changed", {
      vehicleId: "VIN1",
      vehicleName: "Tesla",
      isPluggedIn: true,
      isHome: null,
    });

    expect(db.inserts).toHaveLength(0);
  });

  it("throttles unchanged high-frequency telemetry bursts to once per minute while logging state transitions immediately", () => {
    let nowMs = 1_700_000_000_000;
    const throttledEmitter = new TypedEventEmitter();
    const throttledDb = new MockDb();
    const throttledDbMock = throwingMock<AppDatabase>("AppDatabase", {
      insertVehiclePollLog: (input) => throttledDb.insertVehiclePollLog(input),
    });
    new VehicleFetchLogger(
      throttledDbMock,
      throttledEmitter,
      logger,
      () => nowMs,
    );

    // First observation always recorded
    throttledEmitter.emit("vehicle_update", sampleState);
    expect(throttledDb.inserts).toHaveLength(1);

    // Unchanged burst (2s, 10s, 30s, 59s) -> throttled
    for (const deltaMs of [2_000, 8_000, 20_000, 29_000]) {
      nowMs += deltaMs;
      throttledEmitter.emit("vehicle_update", {
        ...sampleState,
        chargePowerKw: 11.1,
        energyAddedKwh: 4.3,
      });
    }
    expect(throttledDb.inserts).toHaveLength(1);

    // Reaching 60s -> recorded
    nowMs += 1_000;
    throttledEmitter.emit("vehicle_update", sampleState);
    expect(throttledDb.inserts).toHaveLength(2);

    // State transition (chargeAmps changed 1s later) -> recorded immediately
    nowMs += 1_000;
    throttledEmitter.emit("vehicle_update", { ...sampleState, chargeAmps: 12 });
    expect(throttledDb.inserts).toHaveLength(3);

    // State transition (isCharging stopped 1s later) -> recorded immediately
    nowMs += 1_000;
    throttledEmitter.emit("vehicle_update", {
      ...sampleState,
      chargeAmps: 0,
      isCharging: false,
    });
    expect(throttledDb.inserts).toHaveLength(4);
  });
});
