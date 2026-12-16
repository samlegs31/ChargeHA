import { isExternallyControlled } from "./ExternalCharging.ts";
import { CommandPowerGuard, type GuardEnergy } from "./CommandPowerGuard.ts";
import type {
  AdapterVehicleChargeState,
  CallContext,
  VehicleChargeState,
} from "@chargeha/shared";
import { observable } from "@trpc/server/observable";
import type { Observable } from "@trpc/server/observable";
import type { AppDatabase } from "../db/AppDatabase.ts";
import type { VehicleRow } from "../db/types.ts";
import type { EventMap, TypedEventEmitter } from "./TypedEventEmitter.ts";
import type { Logger } from "../lib/Logger.ts";
import type { VehiclePluginRegistry } from "@chargeha/server/bootstrap/VehiclePluginRegistry";
import type {
  VehicleMiddleware,
  VehicleRequestContext,
  VehicleTelemetryUpdate,
} from "@chargeha/plugins/types";
import { parseDecisionInputs } from "../db/Serialization.ts";
import { isHome, parseHomeCoords } from "@chargeha/shared/geo";

const RECENT_LOG_MS = 2 * 60 * 1000; // 2 minutes
const COLD_SEED_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_COMMAND_BACKOFF_SEC = 900; // 15 minutes
const NO_POWER_INITIAL_BACKOFF_SEC = 8; // Short retry during EVSE plug-in handshake

/** Result of a vehicle command (start/stop/setAmps/etc). */
export interface CommandResult {
  success: boolean;
  /** Updated state after command (if successful). */
  state?: VehicleChargeState;
  /** Error message (if failed). */
  error?: string;
}

/** Per-vehicle command backoff state. */
interface CommandBackoffState {
  failures: number;
  backoffUntil: number | null;
}

interface VehicleEntry {
  middleware: VehicleMiddleware;
}

/** Per-vehicle tracking for plug + home transition detection. */
interface PlugTracker {
  wasPluggedIn: boolean;
  wasHome: boolean | null;
  initialized: boolean;
}

/**
 * Internal layer that owns vehicle lifecycle and state. Wraps each vehicle's
 * plugin-provided VehicleMiddleware (which handles caching, API cost decisions,
 * and command execution) and adds:
 *
 * - Lifecycle: add/remove vehicles, sync with DB, initial state seeding
 * - Data access: requestState() for the controller, getState() for SSE/reads
 * - Commands: startChargingAt(), stopCharging() with clamping and backoff
 * - Plug transitions: detects plug-in/plug-out and emits events
 * - Error tracking: per-vehicle poll/command errors with exponential backoff
 * - SSE: subscribeToUpdates / subscribeToErrors for the dashboard
 * - Mode reset: switches charge_now/stop back to auto on unplug
 *
 * Consumers: ChargeController (data + commands), DataRecorder (data),
 * VehicleService (data + commands, from tRPC). None of them touch the plugin
 * adapter directly — everything flows through the middleware.
 */
export class VehicleManager {
  private readonly powerGuard: CommandPowerGuard;
  private commandQueues = new Map<string, Promise<unknown>>();
  private stopGeneration = new Map<string, number>();
  private queuedCommandsByVehicle = new Map<string, number>();
  private activeCommandVehicles = new Set<string>();

  getCommandQueueDepth(vehicleId?: string): number {
    if (vehicleId !== undefined) {
      return this.queuedCommandsByVehicle.get(vehicleId) ?? 0;
    }
    let total = 0;
    for (const count of this.queuedCommandsByVehicle.values()) {
      total += count;
    }
    return total;
  }

  isCommandInFlight(vehicleId: string): boolean {
    return this.activeCommandVehicles.has(vehicleId);
  }

  private enqueueCommand<T>(
    vehicleId: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    this.queuedCommandsByVehicle.set(
      vehicleId,
      (this.queuedCommandsByVehicle.get(vehicleId) ?? 0) + 1,
    );
    const prev = this.commandQueues.get(vehicleId) ?? Promise.resolve();
    const command = prev.then(async () => {
      this.activeCommandVehicles.add(vehicleId);
      try {
        return await fn();
      } finally {
        this.activeCommandVehicles.delete(vehicleId);
        const remaining = (this.queuedCommandsByVehicle.get(vehicleId) ?? 1) -
          1;
        if (remaining > 0) {
          this.queuedCommandsByVehicle.set(vehicleId, remaining);
        } else {
          this.queuedCommandsByVehicle.delete(vehicleId);
          if (this.commandQueues.get(vehicleId) === tail) {
            this.commandQueues.delete(vehicleId);
          }
        }
      }
    });
    const tail = command.catch(() => undefined);
    this.commandQueues.set(vehicleId, tail);
    return command;
  }

  setPowerEnergyReader(reader: () => GuardEnergy): void {
    this.powerGuard.setEnergyReader(reader);
  }

  private vehicles = new Map<string, VehicleEntry>();
  private plugTrackers = new Map<string, PlugTracker>();
  private vehicleErrors = new Map<
    string,
    {
      message: string;
      at: string;
      vehicleName: string;
      source: "fetch" | "command";
    }
  >();
  // Telemetry failure is a safety latch, independent of the latest command error.
  private fetchErrors = new Map<string, {
    message: string;
    at: string;
    vehicleName: string;
    source: "fetch" | "command";
  }>();
  private commandBackoff = new Map<string, CommandBackoffState>();
  private lastEmittedUpdatedAt = new Map<string, string>();
  private readonly db: AppDatabase;
  private readonly eventEmitter: TypedEventEmitter;
  private readonly logger: Logger;
  private readonly vehiclePlugins: VehiclePluginRegistry;

  constructor(
    db: AppDatabase,
    eventEmitter: TypedEventEmitter,
    logger: Logger,
    vehiclePlugins: VehiclePluginRegistry,
  ) {
    this.db = db;
    this.powerGuard = new CommandPowerGuard(db);
    this.eventEmitter = eventEmitter;
    this.logger = logger;
    this.vehiclePlugins = vehiclePlugins;

    // Reset charge_now/stop → auto on unplug. Both are one-shot manual
    // overrides that should not persist across charging sessions.
    this.eventEmitter.subscribe("vehicle_plug_changed", (data) => {
      if (!data.isPluggedIn) {
        this.resetModeOnUnplug(data.vehicleId, data.vehicleName);
      }
    });
  }

  // ── Vehicle lifecycle ─────────────────────────────────────────────────

  async addVehicle(row: VehicleRow): Promise<void> {
    if (this.vehicles.has(row.id)) return;

    const plugin = this.vehiclePlugins.get(row.adapterType);
    if (!plugin) {
      this.logger.warn(
        `No plugin registered for adapter type "${row.adapterType}", skipping ${row.id}`,
      );
      return;
    }
    const middleware = await plugin.createMiddleware(row);

    this.vehicles.set(row.id, { middleware });
    this.plugTrackers.set(row.id, {
      wasPluggedIn: false,
      wasHome: null,
      initialized: false,
    });
    this.logger.info(`Vehicle registered: ${row.name} (${row.id})`);
    this.eventEmitter.emit("vehicles_changed", {});

    await this.seedFromRecentLog(row.id, row.name, middleware);
  }

  private async seedFromRecentLog(
    vehicleId: string,
    vehicleName: string,
    middleware: VehicleMiddleware,
  ): Promise<void> {
    try {
      const logs = await this.db.getLastControllerLogPerVehicle();
      const log = logs.find((l) => l.vehicleId === vehicleId);
      if (log) {
        const logMs = new Date(log.timestamp + "Z").getTime();
        const logAge = Date.now() - logMs;
        const inputs = parseDecisionInputs(log.inputsJson);
        if (
          Number.isFinite(logAge) && logAge < COLD_SEED_MAX_AGE_MS &&
          inputs?.vehicleState
        ) {
          const vs = inputs.vehicleState;
          const isRecent = logAge < RECENT_LOG_MS;
          middleware.seedState({
            vehicleId,
            vehicleName,
            batteryLevel: vs.batteryLevel,
            chargeLimit: vs.chargeLimit,
            // Only trust active charging across an immediate (<2 min) restart;
            // older cold seeds restore home/plug/SOC so scheduled or solar wakes
            // still work without falsely claiming the sleeping car is charging.
            isCharging: isRecent ? vs.isCharging : false,
            isPluggedIn: vs.isPluggedIn,
            isOnline: false,
            chargeAmps: vs.chargeAmps,
            chargeAmpsMax: vs.chargeAmpsMax,
            chargeAmpsMin: vs.chargeAmpsMin,
            chargePowerKw: 0,
            chargerVoltage: 0,
            chargerPhases: 1,
            energyAddedKwh: 0,
            minutesToFull: 0,
            chargePortOpen: vs.isPluggedIn,
            lastUpdated: isRecent
              ? new Date().toISOString()
              : new Date(logMs).toISOString(),
            latitude: vs.latitude ?? null,
            longitude: vs.longitude ?? null,
          });
          this.plugTrackers.set(vehicleId, {
            wasPluggedIn: vs.isPluggedIn,
            wasHome: null,
            initialized: true,
          });
          this.logger.info(
            isRecent
              ? `${vehicleName}: seeded from log (${
                Math.round(logAge / 1000)
              }s old)`
              : `${vehicleName}: cold-seeded position/plug state from log (${
                Math.round(logAge / 60_000)
              }m old)`,
          );
          return;
        }
      }

      // Fallback when the newest controller log had vehicleState=null (e.g.
      // back-to-back container restarts while the car stayed asleep): seed
      // cold state from the latest vehicle_poll_logs row within 24 hours.
      const pollPage = await this.db.logs.getVehiclePollLogsPaginated({
        vehicleId,
        limit: 1,
        offset: 0,
      });
      const pollRow = pollPage.rows[0];
      if (!pollRow) return;
      const pollMs = new Date(pollRow.timestamp + "Z").getTime();
      const pollAge = Date.now() - pollMs;
      if (!Number.isFinite(pollAge) || pollAge >= COLD_SEED_MAX_AGE_MS) return;

      const [homeLat, homeLng] = pollRow.isHome
        ? await Promise.all([
          this.db.getConfig("home_latitude"),
          this.db.getConfig("home_longitude"),
        ])
        : [null, null];
      const home = parseHomeCoords(homeLat, homeLng);

      middleware.seedState({
        vehicleId,
        vehicleName,
        batteryLevel: pollRow.batteryLevel,
        chargeLimit: pollRow.chargeLimit,
        isCharging: false,
        isPluggedIn: pollRow.isPluggedIn,
        isOnline: false,
        chargeAmps: pollRow.chargeAmps,
        chargeAmpsMax: pollRow.chargeAmpsMax,
        chargeAmpsMin: 5,
        chargePowerKw: 0,
        chargerVoltage: pollRow.chargerVoltage,
        chargerPhases: 1,
        energyAddedKwh: pollRow.energyAddedKwh,
        minutesToFull: 0,
        chargePortOpen: pollRow.isPluggedIn,
        lastUpdated: new Date(pollMs).toISOString(),
        latitude: pollRow.isHome && home ? home.lat : null,
        longitude: pollRow.isHome && home ? home.lng : null,
      });
      this.plugTrackers.set(vehicleId, {
        wasPluggedIn: pollRow.isPluggedIn,
        wasHome: null,
        initialized: true,
      });
      this.logger.info(
        `${vehicleName}: cold-seeded from vehicle poll log (${
          Math.round(pollAge / 60_000)
        }m old)`,
      );
    } catch (e) {
      this.logger.debug(
        `${vehicleId}: could not seed from log, falling through to poll`,
        e,
      );
    }
  }

  // deno-lint-ignore require-await
  async removeVehicle(id: string): Promise<void> {
    this.vehicles.delete(id);
    this.plugTrackers.delete(id);
    this.vehicleErrors.delete(id);
    this.fetchErrors.delete(id);
    this.commandQueues.delete(id);
    this.stopGeneration.delete(id);
    this.queuedCommandsByVehicle.delete(id);
    this.activeCommandVehicles.delete(id);
    this.commandBackoff.delete(id);
    this.lastEmittedUpdatedAt.delete(id);
    this.logger.info(`Vehicle removed: ${id}`);
  }

  /** Permanently delete a vehicle: drop live state, delete the row (cascades
   *  its schedules), and renumber remaining priorities so there are no gaps. */
  async deleteVehicle(id: string): Promise<void> {
    await this.removeVehicle(id);
    await this.db.deleteVehicle(id);
    await this.db.resequenceVehiclePriorities();
    this.eventEmitter.emit("vehicles_changed", {});
  }

  // ── Data requests ─────────────────────────────────────────────────────

  /** Request vehicle state via the middleware. Detects plug transitions
   *  and emits events when fresh data arrives. */
  async requestState(
    vehicleId: string,
    context: VehicleRequestContext,
  ): Promise<VehicleChargeState | null> {
    const entry = this.vehicles.get(vehicleId);
    if (!entry) return null;

    // Background observation must not wake or keep an externally managed car awake.
    if (
      !(context.origin.startsWith("user:") && context.forceRefresh) &&
      await isExternallyControlled(this.db, vehicleId)
    ) {
      return this.getState(vehicleId);
    }

    try {
      const previousUpdatedAt = entry.middleware.getCachedState()?.lastUpdated;
      const raw = await entry.middleware.requestState(context);
      if (!raw) return null;
      const state = await this.wrapWithIsHome(raw);

      this.detectTransitions(vehicleId, state);

      if (this.lastEmittedUpdatedAt.get(vehicleId) !== state.lastUpdated) {
        this.lastEmittedUpdatedAt.set(vehicleId, state.lastUpdated);
        this.eventEmitter.emit("vehicle_update", state);
      }

      // A cached response for an online/charging car is not evidence that a
      // failed telemetry fetch recovered. However, if requestState() resolved
      // without throwing and reports the vehicle offline/asleep and not
      // charging, the live /vehicles probe succeeded and no wake is needed.
      const stored = this.vehicleErrors.get(vehicleId);
      if (
        state.lastUpdated !== previousUpdatedAt ||
        (!state.isOnline && !state.isCharging)
      ) {
        this.fetchErrors.delete(vehicleId);
        if (stored?.source === "fetch") this.clearVehicleError(vehicleId);
      }

      return state;
    } catch (error) {
      const cached = entry.middleware.getCachedState();
      const vehicleName = cached?.vehicleName ?? vehicleId;
      this.reportVehicleError(
        vehicleId,
        vehicleName,
        error instanceof Error ? error.message : String(error),
        "fetch",
      );
      return cached ? await this.wrapWithIsHome(cached) : null;
    }
  }

  async getState(id: string): Promise<VehicleChargeState | null> {
    const raw = this.vehicles.get(id)?.middleware.getCachedState();
    if (!raw) return null;
    return await this.wrapWithIsHome(raw);
  }

  async getAllStates(): Promise<Map<string, VehicleChargeState>> {
    const [lat, lon] = await Promise.all([
      this.db.getConfig("home_latitude"),
      this.db.getConfig("home_longitude"),
    ]);
    const home = parseHomeCoords(lat, lon);
    return new Map(
      [...this.vehicles].flatMap(([id, entry]) => {
        const raw = entry.middleware.getCachedState();
        if (!raw) return [];
        const state: VehicleChargeState = { ...raw, isHome: isHome(home, raw) };
        return [[id, state] as const];
      }),
    );
  }

  private async wrapWithIsHome(
    raw: AdapterVehicleChargeState,
  ): Promise<VehicleChargeState> {
    const [lat, lon] = await Promise.all([
      this.db.getConfig("home_latitude"),
      this.db.getConfig("home_longitude"),
    ]);
    const home = parseHomeCoords(lat, lon);
    return { ...raw, isHome: isHome(home, raw) };
  }

  isVehicleAwake(vehicleId: string): boolean {
    return this.vehicles.get(vehicleId)?.middleware.online ?? false;
  }

  /**
   * Ingest a passive real-time push update from Tesla Fleet Telemetry.
   * Updates middleware cache, runs plug/home transition detection, clears
   * stale fetch errors, pushes `vehicle_update` to SSE clients, and wakes
   * ChargeController on significant charging transitions — with zero REST
   * calls and zero vehicle wakes.
   */
  async ingestTelemetryUpdate(
    vehicleId: string,
    update: VehicleTelemetryUpdate,
  ): Promise<VehicleChargeState | null> {
    const resolvedId = this.vehicles.has(vehicleId)
      ? vehicleId
      : [...this.vehicles.keys()].find(
        (id) => id.toUpperCase() === vehicleId.toUpperCase(),
      );
    if (!resolvedId) return null;

    const entry = this.vehicles.get(resolvedId);
    if (!entry?.middleware.applyTelemetryUpdate) return null;

    const previous = entry.middleware.getCachedState();
    const raw = entry.middleware.applyTelemetryUpdate(update);
    if (!raw) return null;

    const state = await this.wrapWithIsHome(raw);
    this.detectTransitions(resolvedId, state);

    const hasChargingField = update.detailedChargeState !== undefined ||
      update.batteryLevel !== undefined ||
      update.chargeLimit !== undefined ||
      update.chargeAmpsActual !== undefined ||
      update.chargeAmpsRequested !== undefined ||
      update.acChargingPowerKw !== undefined;
    if (hasChargingField) {
      this.fetchErrors.delete(resolvedId);
      const stored = this.vehicleErrors.get(resolvedId);
      if (stored?.source === "fetch") this.clearVehicleError(resolvedId);
    }

    if (this.lastEmittedUpdatedAt.get(resolvedId) !== state.lastUpdated) {
      this.lastEmittedUpdatedAt.set(resolvedId, state.lastUpdated);
      this.eventEmitter.emit("vehicle_update", state);
    }

    const significantChange = previous !== null && (
      previous.isCharging !== state.isCharging ||
      previous.chargeLimit !== state.chargeLimit ||
      previous.chargeAmps !== state.chargeAmps
    );
    // If Fleet Telemetry confirms power is now flowing (e.g. charger finished
    // plug-in handshake), immediately lift any short no_power handshake backoff
    // so the controller can adjust amps without waiting.
    if (
      state.isCharging ||
      (update.detailedChargeState !== undefined &&
        update.detailedChargeState !== "NoPower" &&
        update.detailedChargeState !== "Disconnected")
    ) {
      const bs = this.commandBackoff.get(resolvedId);
      if (bs && bs.failures === 1 && bs.backoffUntil !== null) {
        const remaining = bs.backoffUntil - Date.now();
        if (remaining > 0 && remaining <= NO_POWER_INITIAL_BACKOFF_SEC * 1000) {
          this.resetCommandBackoff(resolvedId);
        }
      }
    }
    if (
      significantChange && !(await isExternallyControlled(this.db, resolvedId))
    ) {
      this.eventEmitter.emit("vehicle_telemetry_changed", {
        vehicleId: resolvedId,
        vehicleName: state.vehicleName,
      });
    }

    return state;
  }

  // ── Commands ──────────────────────────────────────────────────────────

  /** Start or adjust charging. Handles: clamp amps → set amps → start →
   *  error/backoff tracking. The middleware handles wake internally.
   *  Idempotent: only sends commands when state differs from target. */
  startChargingAt(
    vehicleId: string,
    amps: number,
    ctx: CallContext,
    state: VehicleChargeState,
    options: { force?: boolean } = {},
  ): Promise<CommandResult> {
    const generation = this.stopGeneration.get(vehicleId) ?? 0;
    return this.enqueueCommand(vehicleId, () => {
      if ((this.stopGeneration.get(vehicleId) ?? 0) !== generation) {
        return Promise.resolve({
          success: false,
          error: "Charging request superseded by stop",
        });
      }
      return this.startChargingGuarded(vehicleId, amps, ctx, state, options);
    });
  }

  private async startChargingGuarded(
    vehicleId: string,
    amps: number,
    ctx: CallContext,
    state: VehicleChargeState,
    { force = false } = {},
  ): Promise<CommandResult> {
    if (
      !ctx.origin.startsWith("user:") &&
      await isExternallyControlled(this.db, vehicleId)
    ) {
      return {
        success: false,
        error: "Charging is controlled by an external charger",
      };
    }
    const entry = this.vehicles.get(vehicleId);
    if (!entry) return { success: false, error: "Vehicle not registered" };

    const { backedOff, remainingMs } = this.isBackedOff(vehicleId);
    if (backedOff && !force) {
      this.logger.info(
        `Command backoff active for ${vehicleId}, ${
          Math.round((remainingMs ?? 0) / 1000)
        }s remaining`,
      );
      return { success: false, error: "Command backoff active" };
    }

    try {
      const latestState = await this.getState(vehicleId);
      const callerTs = Date.parse(state.lastUpdated);
      const latestTs = latestState ? Date.parse(latestState.lastUpdated) : NaN;
      const effectiveState = latestState && Number.isFinite(latestTs) &&
          (!Number.isFinite(callerTs) || latestTs > callerTs)
        ? latestState
        : state;

      const permitted = await this.powerGuard.limit(
        effectiveState,
        Math.max(effectiveState.chargeAmpsMin, Math.round(amps)),
        {
          allowUnavailableEnergy: ctx.origin === "controller:schedule" ||
            ctx.origin.startsWith("controller:schedule:"),
        },
      );
      if (permitted < effectiveState.chargeAmpsMin) {
        if (effectiveState.isCharging) {
          await this.stopChargingGuarded(vehicleId, ctx, effectiveState, {
            force: true,
          });
        }
        return {
          success: false,
          error:
            "Charging blocked by configured electrical limits or unavailable home energy data",
        };
      }
      const clampedAmps = permitted;

      const actualAmps = effectiveState.chargeAmpsActual;
      const measuredAmpsAvailable = actualAmps !== undefined && actualAmps > 0;
      const measuredAmpsMismatch = measuredAmpsAvailable &&
        actualAmps !== clampedAmps;
      const ampsChanged = effectiveState.chargeAmps !== clampedAmps ||
        measuredAmpsMismatch;

      // Set amps first (whether or not currently charging)
      if (ampsChanged) {
        const ok = await entry.middleware.setChargeAmps(
          clampedAmps,
          { ...ctx, origin: `${ctx.origin}:set-amps` },
        );
        if (!ok) {
          throw new Error(
            `setChargeAmps(${clampedAmps}) rejected by vehicle`,
          );
        }
      }

      // Start charging if not already
      if (!effectiveState.isCharging) {
        const ok = await entry.middleware.startCharging(
          { ...ctx, origin: `${ctx.origin}:start` },
        );
        if (!ok) throw new Error("startCharging rejected by vehicle");
        this.logger.info(`Started ${vehicleId} at ${clampedAmps}A`);
      }

      this.resetCommandBackoff(vehicleId);
      this.clearVehicleError(vehicleId);
      const commandState = await this.publishCommandState(vehicleId);
      return {
        success: true,
        state: commandState,
      };
    } catch (error) {
      this.applyCommandBackoff(vehicleId, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /** Stop charging. Handles: send stop → error/backoff tracking.
   *  The middleware updates cached state on success.
   *  Idempotent: only sends stop when vehicle is currently charging. */
  stopCharging(
    vehicleId: string,
    ctx: CallContext,
    state: VehicleChargeState,
    options: { force?: boolean } = {},
  ): Promise<CommandResult> {
    this.stopGeneration.set(
      vehicleId,
      (this.stopGeneration.get(vehicleId) ?? 0) + 1,
    );
    return this.enqueueCommand(
      vehicleId,
      () => this.stopChargingGuarded(vehicleId, ctx, state, options),
    );
  }

  private async stopChargingGuarded(
    vehicleId: string,
    ctx: CallContext,
    state: VehicleChargeState,
    { force = false } = {},
  ): Promise<CommandResult> {
    if (
      !ctx.origin.startsWith("user:") &&
      await isExternallyControlled(this.db, vehicleId)
    ) {
      return {
        success: false,
        error: "Charging is controlled by an external charger",
      };
    }
    const entry = this.vehicles.get(vehicleId);
    if (!entry) return { success: false, error: "Vehicle not registered" };

    // A START may have completed while this STOP waited in the command queue.
    // Consult command-updated state at execution time, not just the caller's snapshot.
    const currentState = await this.getState(vehicleId) ?? state;
    if (!currentState.isCharging && !state.isCharging) {
      return { success: true, state: currentState };
    }

    const { backedOff, remainingMs } = this.isBackedOff(vehicleId);
    if (backedOff && !force) {
      this.logger.info(
        `Command backoff active for ${vehicleId}, ${
          Math.round((remainingMs ?? 0) / 1000)
        }s remaining`,
      );
      return { success: false, error: "Command backoff active" };
    }

    try {
      const ok = await entry.middleware.stopCharging(
        { ...ctx, origin: `${ctx.origin}:stop` },
      );
      if (!ok) throw new Error("stopCharging rejected by vehicle");
      this.logger.info(`Stopped ${vehicleId}`);

      this.resetCommandBackoff(vehicleId);
      this.clearVehicleError(vehicleId);
      const commandState = await this.publishCommandState(vehicleId);
      return {
        success: true,
        state: commandState,
      };
    } catch (error) {
      this.applyCommandBackoff(vehicleId, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /** Set the charge limit without polling or waking first. The cached plug
   *  state is checked before the plugin command path can perform a wake. */
  setChargeLimit(
    vehicleId: string,
    percent: number,
    ctx: CallContext,
  ): Promise<CommandResult> {
    return this.enqueueCommand(
      vehicleId,
      () => this.setChargeLimitGuarded(vehicleId, percent, ctx),
    );
  }

  private async setChargeLimitGuarded(
    vehicleId: string,
    percent: number,
    ctx: CallContext,
  ): Promise<CommandResult> {
    if (
      !ctx.origin.startsWith("user:") &&
      await isExternallyControlled(this.db, vehicleId)
    ) {
      return {
        success: false,
        error: "Charging is controlled by an external charger",
      };
    }
    const entry = this.vehicles.get(vehicleId);
    if (!entry) return { success: false, error: "Vehicle not registered" };

    if (!Number.isInteger(percent) || percent < 50 || percent > 100) {
      return {
        success: false,
        error: "Charge limit must be between 50 and 100%",
      };
    }

    const state = await this.getState(vehicleId);
    if (!state?.isPluggedIn) {
      return {
        success: false,
        error: "Vehicle must be plugged in to change the charge limit",
      };
    }
    if (Math.round(state.chargeLimit) === percent) {
      return { success: true, state };
    }

    const middleware = entry.middleware;
    if (typeof middleware.setChargeLimit !== "function") {
      return {
        success: false,
        error: "Charge-limit control is not supported by this vehicle",
      };
    }

    const { backedOff, remainingMs } = this.isBackedOff(vehicleId);
    if (backedOff) {
      this.logger.info(
        `Command backoff active for ${vehicleId}, ${
          Math.round((remainingMs ?? 0) / 1000)
        }s remaining`,
      );
      return {
        success: false,
        error: "Vehicle control is temporarily unavailable",
      };
    }

    try {
      const ok = await middleware.setChargeLimit(percent, ctx);
      if (!ok) {
        throw new Error(`setChargeLimit(${percent}) rejected by vehicle`);
      }

      this.resetCommandBackoff(vehicleId);
      this.clearVehicleError(vehicleId);
      const commandState = await this.publishCommandState(vehicleId);
      return {
        success: true,
        state: commandState,
      };
    } catch (error) {
      this.applyCommandBackoff(vehicleId, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Publish command-accepted state immediately instead of making the dashboard
   * wait for the next controller poll. The middleware cache deliberately keeps
   * the old telemetry timestamp/power until vehicle_data confirms it, while
   * exposing accepted control fields such as isCharging and chargeAmps.
   */
  private async publishCommandState(
    vehicleId: string,
  ): Promise<VehicleChargeState | undefined> {
    const state = await this.getState(vehicleId);
    if (!state) return undefined;
    this.eventEmitter.emit("vehicle_update", state);
    return state;
  }

  // ── Error tracking ────────────────────────────────────────────────────

  reportVehicleError(
    vehicleId: string,
    vehicleName: string,
    error: string,
    source: "fetch" | "command" = "command",
  ): void {
    const record = {
      message: error,
      at: new Date().toISOString(),
      vehicleName,
      source,
    };
    this.vehicleErrors.set(vehicleId, record);
    if (source === "fetch") this.fetchErrors.set(vehicleId, record);
    this.logger.debug(`${vehicleName}: ${source} error reported — ${error}`);
    this.eventEmitter.emit("vehicle_error", {
      vehicleId,
      vehicleName,
      error,
      source,
    });
  }

  clearVehicleError(vehicleId: string): void {
    const stored = this.vehicleErrors.get(vehicleId);
    if (!stored) return;
    const fetchError = this.fetchErrors.get(vehicleId);
    if (fetchError) this.vehicleErrors.set(vehicleId, fetchError);
    else this.vehicleErrors.delete(vehicleId);
    this.eventEmitter.emit("vehicle_error", {
      vehicleId,
      vehicleName: stored.vehicleName,
      error: fetchError?.message ?? null,
      source: fetchError?.source ?? stored.source,
    });
  }

  getVehicleError(
    vehicleId: string,
  ): { message: string; at: string } | null {
    const stored = this.vehicleErrors.get(vehicleId);
    if (!stored) return null;
    return { message: stored.message, at: stored.at };
  }

  hasVehicleFetchError(vehicleId: string): boolean {
    return this.fetchErrors.has(vehicleId);
  }

  getVehicleFetchError(
    vehicleId: string,
  ): { message: string; at: string } | null {
    return this.fetchErrors.get(vehicleId) ?? null;
  }

  /** Check whether commands for this vehicle are backed off due to repeated failures. */
  isBackedOff(vehicleId: string): { backedOff: boolean; remainingMs?: number } {
    const bs = this.commandBackoff.get(vehicleId);
    if (!bs?.backoffUntil) return { backedOff: false };
    const remaining = bs.backoffUntil - Date.now();
    if (remaining <= 0) {
      bs.backoffUntil = null;
      return { backedOff: false };
    }
    return { backedOff: true, remainingMs: remaining };
  }

  // ── SSE subscriptions ─────────────────────────────────────────────────

  subscribeToUpdates(): Observable<VehicleChargeState, unknown> {
    return observable<VehicleChargeState>((emit) => {
      const abort = new AbortController();
      this.getAllStates().then((allStates) => {
        if (abort.signal.aborted) return;
        allStates.forEach((state) => emit.next(state));
      }).catch((err) => {
        this.logger.error("Failed to emit initial states to subscriber:", err);
      });

      const unsubscribe = this.eventEmitter.subscribe(
        "vehicle_update",
        (data) => {
          emit.next(data);
        },
      );

      return () => {
        abort.abort();
        unsubscribe();
      };
    });
  }

  subscribeToErrors(): Observable<EventMap["vehicle_error"], unknown> {
    return observable<EventMap["vehicle_error"]>((emit) => {
      this.vehicleErrors.forEach((error, vehicleId) => {
        emit.next({
          vehicleId,
          vehicleName: error.vehicleName,
          error: error.message,
          source: error.source,
        });
      });

      const unsubscribe = this.eventEmitter.subscribe(
        "vehicle_error",
        (data) => {
          emit.next(data);
        },
      );

      return unsubscribe;
    });
  }

  // ── Utilities ─────────────────────────────────────────────────────────

  getVehicleIds(): string[] {
    return [...this.vehicles.keys()];
  }

  hasVehicle(id: string): boolean {
    return this.vehicles.has(id);
  }

  // ── Private ───────────────────────────────────────────────────────────

  private detectTransitions(
    vehicleId: string,
    newState: VehicleChargeState,
  ): void {
    const tracker = this.plugTrackers.get(vehicleId);
    if (!tracker) return;

    // First data for this vehicle — observe without firing events
    // to avoid false alerts on server restart.
    if (!tracker.initialized) {
      tracker.initialized = true;
      tracker.wasPluggedIn = newState.isPluggedIn;
      tracker.wasHome = newState.isHome;
      return;
    }

    // Plug transition
    if (newState.isPluggedIn !== tracker.wasPluggedIn) {
      this.eventEmitter.emit("vehicle_plug_changed", {
        vehicleId,
        vehicleName: newState.vehicleName,
        isPluggedIn: newState.isPluggedIn,
        isHome: newState.isHome,
      });
      tracker.wasPluggedIn = newState.isPluggedIn;
    }

    // Arrived-home transition: false → true.
    // Strict equality (not !wasHome) — null (location unknown) does not count
    // as "away", so null → true is not treated as an arrival.
    if (tracker.wasHome === false && newState.isHome === true) {
      this.eventEmitter.emit("vehicle_arrived_home", {
        vehicleId,
        vehicleName: newState.vehicleName,
        isPluggedIn: newState.isPluggedIn,
        soc: newState.batteryLevel,
        chargeLimit: newState.chargeLimit,
      });
    }
    tracker.wasHome = newState.isHome;
  }

  private async resetModeOnUnplug(
    vehicleId: string,
    vehicleName: string,
  ): Promise<void> {
    try {
      const vehicle = await this.db.getVehicle(vehicleId);
      if (vehicle?.mode === "charge_now" || vehicle?.mode === "stop") {
        await this.db.updateVehicleMode(vehicleId, "auto");
        this.logger.info(
          `${vehicleName} unplugged — reset mode from ${vehicle.mode} to auto`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to reset mode for ${vehicleName}:`,
        error,
      );
    }
  }

  /** Apply exponential backoff after a command failure and report the error. */
  private applyCommandBackoff(vehicleId: string, error: unknown): void {
    const existing = this.commandBackoff.get(vehicleId);
    const bs = existing ?? { failures: 0, backoffUntil: null };
    if (!existing) this.commandBackoff.set(vehicleId, bs);
    bs.failures++;

    const errorMsg = error instanceof Error ? error.message : String(error);
    const isTransientNoPower = /\bno_power\b/i.test(errorMsg);
    if (isTransientNoPower && bs.failures === 1) {
      bs.backoffUntil = Date.now() + NO_POWER_INITIAL_BACKOFF_SEC * 1000;
      this.logger.info(
        `Transient no_power for ${vehicleId} — retrying in ${NO_POWER_INITIAL_BACKOFF_SEC}s (${errorMsg})`,
      );
      return;
    }

    const backoffSec = Math.min(
      MAX_COMMAND_BACKOFF_SEC,
      30 * Math.pow(2, Math.max(0, bs.failures - 1)),
    );
    bs.backoffUntil = Date.now() + backoffSec * 1000;

    const cached = this.vehicles.get(vehicleId)?.middleware.getCachedState();
    const vehicleName = cached?.vehicleName ?? vehicleId;
    this.reportVehicleError(vehicleId, vehicleName, errorMsg, "command");
    this.logger.error(
      `Command failed for ${vehicleId} (backoff ${backoffSec}s):`,
      error,
    );
  }

  /** Reset command backoff after a successful command. */
  private resetCommandBackoff(vehicleId: string): void {
    const bs = this.commandBackoff.get(vehicleId);
    if (bs) {
      bs.failures = 0;
      bs.backoffUntil = null;
    }
  }
}
