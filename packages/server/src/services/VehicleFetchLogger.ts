import type { VehicleChargeState } from "@chargeha/shared";
import type { AppDatabase } from "../db/AppDatabase.ts";
import type { Logger } from "../lib/Logger.ts";
import type { TypedEventEmitter } from "./TypedEventEmitter.ts";

const MIN_LOG_INTERVAL_MS = 60_000;

interface LastLoggedSnapshot {
  atMs: number;
  isOnline: boolean;
  isPluggedIn: boolean;
  isCharging: boolean;
  isHome: boolean;
  batteryLevel: number;
  chargeLimit: number;
  chargeAmps: number;
}

/**
 * Records vehicle telemetry observations into `vehicle_poll_logs`.
 * Throttles unchanged high-frequency Fleet Telemetry bursts to at most once
 * per minute per vehicle (while logging state transitions immediately) to
 * protect Raspberry Pi SD-card longevity.
 */
export class VehicleFetchLogger {
  private readonly lastLogged = new Map<string, LastLoggedSnapshot>();

  constructor(
    db: AppDatabase,
    eventEmitter: TypedEventEmitter,
    logger: Logger,
    private readonly now: () => number = () => Date.now(),
  ) {
    eventEmitter.subscribe("vehicle_update", (state) => {
      if (!this.shouldRecord(state)) return;

      db.insertVehiclePollLog({
        vehicleId: state.vehicleId,
        vehicleName: state.vehicleName,
        isOnline: state.isOnline,
        isPluggedIn: state.isPluggedIn,
        isCharging: state.isCharging,
        batteryLevel: state.batteryLevel,
        chargeLimit: state.chargeLimit,
        chargeAmps: state.chargeAmps,
        chargeAmpsMax: state.chargeAmpsMax,
        chargePowerKw: state.chargePowerKw,
        chargerVoltage: state.chargerVoltage,
        energyAddedKwh: state.energyAddedKwh,
        minutesToFull: state.minutesToFull,
        isHome: state.isHome ?? false,
      }).catch((err) => {
        logger.error(
          `Failed to write fetch log for ${state.vehicleName}:`,
          err,
        );
      });
    });
  }

  private shouldRecord(state: VehicleChargeState): boolean {
    const nowMs = this.now();
    const isHome = state.isHome ?? false;
    const prev = this.lastLogged.get(state.vehicleId);
    const changed = !prev ||
      prev.isOnline !== state.isOnline ||
      prev.isPluggedIn !== state.isPluggedIn ||
      prev.isCharging !== state.isCharging ||
      prev.isHome !== isHome ||
      prev.batteryLevel !== state.batteryLevel ||
      prev.chargeLimit !== state.chargeLimit ||
      prev.chargeAmps !== state.chargeAmps;

    if (!changed && prev && nowMs - prev.atMs < MIN_LOG_INTERVAL_MS) {
      return false;
    }

    this.lastLogged.set(state.vehicleId, {
      atMs: nowMs,
      isOnline: state.isOnline,
      isPluggedIn: state.isPluggedIn,
      isCharging: state.isCharging,
      isHome,
      batteryLevel: state.batteryLevel,
      chargeLimit: state.chargeLimit,
      chargeAmps: state.chargeAmps,
    });
    return true;
  }
}
