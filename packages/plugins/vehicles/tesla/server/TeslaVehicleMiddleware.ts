import {
  type AppearanceStore,
  readAppearance,
  type TeslaAppearance,
} from "./TeslaAppearance.ts";
import type {
  AdapterVehicleChargeState,
  CallContext,
  VehicleAdapter,
} from "@chargeha/shared";
import type {
  DetailedChargeState,
  VehicleMiddleware,
  VehicleRequestContext,
  VehicleTelemetryUpdate,
} from "../../../types.ts";
import type { Logger } from "@chargeha/server/lib/Logger";
import { TeslaApiStrategy, WAKE_COOLDOWN_MS } from "./TeslaApiStrategy.ts";

// Rate-limit floor for the free /vehicles probe in the polling path.
// Caps probes at 1/min/vehicle regardless of controller loop config,
// keeping us well clear of Tesla's /vehicles rate limit (~13/min).
// Bypassed for forceRefresh (user-initiated) and command paths.
const ONLINE_CHECK_DEBOUNCE_MS = 60_000;

// Active command fast path: if we directly confirmed the car online within this
// window (via a live probe, fetch, wake, or accepted command), send active
// solar commands without a redundant /vehicles probe and fall back to
// ensureOnline() + one retry if the command errors.
const COMMAND_ONLINE_FAST_PATH_MS = 30_000;

// Circuit-breaker durations when Tesla rejects requests due to account quota,
// auth expiry, or rate limiting. Prevents 4s controller loops from hammering
// Tesla with thousands of failed requests.
const QUOTA_OR_AUTH_BACKOFF_MS = 15 * 60_000;
const RATE_LIMIT_BACKOFF_MS = 2 * 60_000;
const SOFTWARE_UPDATE_BACKOFF_MS = 10 * 60_000;

// After two consecutive online+unplugged vehicle_data fetches (initial + 5 min
// follow-up), widen the window to 20 min so Tesla's ~12-15 min sleep timer can
// expire instead of keeping an unplugged car awake indefinitely.
const MAX_FAST_UNPLUGGED_FETCHES = 2;
const SLEEP_ALLOWANCE_UNPLUGGED_MS = 20 * 60_000;

// Real-time Fleet Telemetry stream parameters:
// - After a command, wait up to 15s for the live telemetry stream to confirm
//   the new current/state before falling back to a REST vehicle_data call.
// - While actively charging on Fleet Telemetry, fall back to REST if no packet
//   arrives for 90s; while connected and idle, allow up to 10 min of silence.
const COMMAND_TELEMETRY_GRACE_MS = 15_000;
const TELEMETRY_CHARGING_STALE_MS = 90_000;
const TELEMETRY_IDLE_STALE_MS = 10 * 60_000;
// While Fleet Telemetry reports DetailedChargeState=NoPower right after plug-in
// (EVSE contactor handshake typically takes 1-4s), defer automatic charge_start
// rather than sending a command guaranteed to fail with `no_power`.
const NO_POWER_TELEMETRY_HOLD_MS = 15_000;
const DEFAULT_MIN_CHARGE_AMPS = 5;
const DEFAULT_MAX_CHARGE_AMPS = 32;

type TeslaCachedState = Omit<AdapterVehicleChargeState, "isOnline"> & {
  /** Sensed Tesla AC input current. chargeAmps remains the control target. */
  chargeAmpsActual?: number;
};

/**
 * Tesla-specific vehicle middleware. Wraps the adapter with caching and
 * cost-aware API decisions. All wake/fetch/staleness logic is delegated
 * to TeslaApiStrategy — this class only handles I/O execution.
 */
export class TeslaVehicleMiddleware implements VehicleMiddleware {
  private readonly adapter: VehicleAdapter;
  private readonly logger: Logger;
  private readonly strategy: TeslaApiStrategy;

  // isOnline lives on lastKnownOnline (live, refreshed every probe).
  // Strip it from the cached snapshot to avoid two sources of truth —
  // getCachedState() merges them when returning to consumers.
  private cachedState: TeslaCachedState | null = null;
  private lastKnownOnline = false;
  private lastFetchAtMs = 0;
  private lastWakeAtMs = 0;
  private lastOnlineCheckAtMs = 0;
  private lastConfirmedOnlineAtMs: number | null = null;
  private lastOnlineCheckError: Error | null = null;
  private apiBlockedUntilMs = 0;
  private apiBlockedError: Error | null = null;
  private consecutiveOnlineUnpluggedFetches = 0;
  private telemetryConnected = false;
  private lastTelemetryAtMs = 0;
  private lastChargingTelemetryAtMs = 0;
  private detailedChargeState: DetailedChargeState | null = null;
  private lastDetailedChargeStateAtMs = 0;
  private pendingCommandTelemetrySinceMs: number | null = null;
  private pendingTelemetryFields: Partial<VehicleTelemetryUpdate> = {};

  private appearance: TeslaAppearance;

  constructor(
    adapter: VehicleAdapter,
    logger: Logger,
    private appearanceStore?: AppearanceStore,
    private vehicleMeta?: { vehicleId: string; vehicleName: string },
  ) {
    this.appearance = appearanceStore?.initial ?? {};
    this.adapter = adapter;
    this.logger = logger;
    this.strategy = new TeslaApiStrategy();
  }

  // ── Public: data ──────────────────────────────────────────────────────

  get online(): boolean {
    return this.lastKnownOnline;
  }

  getCachedState(): AdapterVehicleChargeState | null {
    return this.cachedState
      ? {
        ...this.cachedState,
        ...this.appearance,
        isOnline: this.lastKnownOnline,
      }
      : null;
  }

  seedState(state: AdapterVehicleChargeState): void {
    if (this.cachedState) {
      this.logger.debug("seedState skipped: cache already has data");
      return;
    }
    this.logger.debug(
      `seedState: batteryLevel=${state.batteryLevel}% pluggedIn=${state.isPluggedIn}`,
    );
    const { isOnline: _isOnline, ...rest } = state;
    this.cachedState = rest;
  }

  /**
   * Apply a passive real-time push update from Tesla Fleet Telemetry.
   * Updates cached charging/location state and online status at zero Fleet API
   * cost without ever waking sleeping vehicles.
   */
  applyTelemetryUpdate(
    update: VehicleTelemetryUpdate,
  ): AdapterVehicleChargeState | null {
    const nowMs = update.receivedAtMs;

    if (update.connected === false) {
      this.telemetryConnected = false;
      this.detailedChargeState = null;
      this.lastDetailedChargeStateAtMs = 0;
      this.clearOnlineConfirmation();
      return null;
    }

    const hasChargingField = update.detailedChargeState !== undefined ||
      update.batteryLevel !== undefined ||
      update.chargeLimit !== undefined ||
      update.chargeAmpsActual !== undefined ||
      update.chargeAmpsRequested !== undefined ||
      update.chargeAmpsMax !== undefined ||
      update.acChargingPowerKw !== undefined ||
      update.chargerVoltage !== undefined ||
      update.chargerPhases !== undefined ||
      update.chargePortOpen !== undefined ||
      update.minutesToFull !== undefined ||
      update.energyAddedKwh !== undefined;
    const hasLocationField = update.latitude !== undefined &&
      update.longitude !== undefined;

    if (update.connected === true || hasChargingField || hasLocationField) {
      this.telemetryConnected = true;
      this.lastTelemetryAtMs = Math.max(this.lastTelemetryAtMs, nowMs);
      this.lastOnlineCheckError = null;
      this.markOnlineConfirmed(nowMs);
    }

    if (hasChargingField) {
      this.lastChargingTelemetryAtMs = Math.max(
        this.lastChargingTelemetryAtMs,
        nowMs,
      );
    }

    if (!hasChargingField && !hasLocationField) {
      return this.cachedState ? this.getCachedState() : null;
    }

    // Buffer incoming fields so cold boot can assemble a safe baseline once
    // all essential charging values arrive.
    this.pendingTelemetryFields = {
      ...this.pendingTelemetryFields,
      ...update,
    };

    if (!this.cachedState) {
      const buf = this.pendingTelemetryFields;
      if (
        buf.detailedChargeState === undefined ||
        buf.batteryLevel === undefined ||
        buf.chargeLimit === undefined
      ) {
        return null;
      }
      this.cachedState = {
        vehicleId: this.vehicleMeta?.vehicleId ?? "",
        vehicleName: this.vehicleMeta?.vehicleName ?? "Tesla",
        batteryLevel: buf.batteryLevel,
        chargeLimit: buf.chargeLimit,
        isCharging: false,
        isPluggedIn: false,
        chargeAmps: buf.chargeAmpsRequested ?? buf.chargeAmpsActual ?? 0,
        chargeAmpsActual: buf.chargeAmpsActual ?? 0,
        chargeAmpsMax: buf.chargeAmpsMax ?? DEFAULT_MAX_CHARGE_AMPS,
        chargeAmpsMin: DEFAULT_MIN_CHARGE_AMPS,
        chargePowerKw: buf.acChargingPowerKw ?? 0,
        chargerVoltage: buf.chargerVoltage ?? 0,
        chargerPhases: buf.chargerPhases ?? 1,
        energyAddedKwh: buf.energyAddedKwh ?? 0,
        minutesToFull: buf.minutesToFull ?? 0,
        chargePortOpen: buf.chargePortOpen ?? false,
        lastUpdated: new Date(nowMs).toISOString(),
        latitude: buf.latitude ?? null,
        longitude: buf.longitude ?? null,
      };
      // Apply the full buffered snapshot through the normal field merger below.
      return this.mergeTelemetryFieldsIntoCache(buf, nowMs, true);
    }

    return this.mergeTelemetryFieldsIntoCache(update, nowMs, hasChargingField);
  }

  private mergeTelemetryFieldsIntoCache(
    update: Partial<VehicleTelemetryUpdate>,
    nowMs: number,
    hasChargingField: boolean,
  ): AdapterVehicleChargeState | null {
    if (!this.cachedState) return null;
    const next: TeslaCachedState = { ...this.cachedState };

    if (update.batteryLevel !== undefined) {
      next.batteryLevel = update.batteryLevel;
    }
    if (update.chargeLimit !== undefined) {
      next.chargeLimit = update.chargeLimit;
    }
    if (update.chargeAmpsRequested !== undefined) {
      next.chargeAmps = update.chargeAmpsRequested;
    }
    if (update.chargeAmpsActual !== undefined) {
      next.chargeAmpsActual = update.chargeAmpsActual;
    }
    if (update.chargeAmpsMax !== undefined) {
      next.chargeAmpsMax = update.chargeAmpsMax;
    }
    if (update.chargerVoltage !== undefined) {
      next.chargerVoltage = update.chargerVoltage;
    }
    if (update.chargerPhases !== undefined && update.chargerPhases >= 1) {
      next.chargerPhases = update.chargerPhases;
    }
    if (update.chargePortOpen !== undefined) {
      next.chargePortOpen = update.chargePortOpen;
    }
    if (update.minutesToFull !== undefined) {
      next.minutesToFull = update.minutesToFull;
    }
    if (update.energyAddedKwh !== undefined) {
      next.energyAddedKwh = update.energyAddedKwh;
    }
    if (update.latitude !== undefined && update.longitude !== undefined) {
      next.latitude = update.latitude;
      next.longitude = update.longitude;
    }

    if (update.detailedChargeState !== undefined) {
      this.detailedChargeState = update.detailedChargeState;
      this.lastDetailedChargeStateAtMs = Math.max(
        this.lastDetailedChargeStateAtMs,
        nowMs,
      );
      switch (update.detailedChargeState) {
        case "Disconnected":
          next.isPluggedIn = false;
          next.isCharging = false;
          next.chargeAmpsActual = 0;
          next.chargePowerKw = 0;
          next.minutesToFull = 0;
          break;
        case "NoPower":
        case "Stopped":
        case "Complete":
          next.isPluggedIn = true;
          next.isCharging = false;
          next.chargeAmpsActual = 0;
          next.chargePowerKw = 0;
          next.minutesToFull = 0;
          break;
        case "Starting":
        case "Charging":
          next.isPluggedIn = true;
          next.isCharging = true;
          break;
        case "Unknown":
          break;
      }
    }

    // Update live charging power from ACChargingPower or V * A * phases.
    if (update.acChargingPowerKw !== undefined) {
      if (update.acChargingPowerKw > 0.1) {
        next.chargePowerKw = update.acChargingPowerKw;
        next.isCharging = true;
        next.isPluggedIn = true;
      } else {
        next.chargePowerKw = next.isCharging ? update.acChargingPowerKw : 0;
      }
    } else if (
      update.chargeAmpsActual !== undefined ||
      update.chargerVoltage !== undefined ||
      update.chargerPhases !== undefined
    ) {
      const actual = next.chargeAmpsActual ?? 0;
      const phases = next.chargerPhases >= 1 ? next.chargerPhases : 1;
      next.chargePowerKw = Math.round(
        actual * next.chargerVoltage * phases / 10,
      ) / 100;
    }

    if (
      update.detailedChargeState === undefined &&
      update.chargeAmpsActual !== undefined &&
      update.chargeAmpsActual > 0
    ) {
      next.isCharging = true;
      next.isPluggedIn = true;
    }

    if (!next.chargeAmpsMin || next.chargeAmpsMin <= 0) {
      next.chargeAmpsMin = DEFAULT_MIN_CHARGE_AMPS;
    }
    if (next.isPluggedIn) {
      this.consecutiveOnlineUnpluggedFetches = 0;
    }

    next.lastUpdated = new Date(nowMs).toISOString();
    this.cachedState = next;

    if (hasChargingField) {
      this.lastFetchAtMs = Math.max(this.lastFetchAtMs, nowMs);
      if (
        this.pendingCommandTelemetrySinceMs !== null &&
        nowMs >= this.pendingCommandTelemetrySinceMs
      ) {
        this.pendingCommandTelemetrySinceMs = null;
      }
    }

    return this.getCachedState();
  }

  private hasFreshTelemetryStream(now = Date.now()): boolean {
    if (
      !this.telemetryConnected ||
      !this.cachedState ||
      this.lastChargingTelemetryAtMs <= 0
    ) {
      return false;
    }
    if (this.pendingCommandTelemetrySinceMs !== null) {
      return (now - this.pendingCommandTelemetrySinceMs) <
        COMMAND_TELEMETRY_GRACE_MS;
    }
    const maxSilenceMs = this.cachedState.isCharging
      ? TELEMETRY_CHARGING_STALE_MS
      : TELEMETRY_IDLE_STALE_MS;
    return (now - this.lastTelemetryAtMs) < maxSilenceMs;
  }

  private markAwaitingPostCommandTelemetry(): void {
    this.lastFetchAtMs = 0;
    if (this.telemetryConnected && this.lastChargingTelemetryAtMs > 0) {
      this.pendingCommandTelemetrySinceMs = Date.now();
    } else {
      this.pendingCommandTelemetrySinceMs = null;
    }
  }

  async requestState(
    context: VehicleRequestContext,
  ): Promise<AdapterVehicleChargeState | null> {
    this.logger.debug(
      `requestState origin=${context.origin} solar=${context.hasSolar} schedule=${context.hasSchedule} blockout=${context.hasBlockout} forceRefresh=${!!context
        .forceRefresh}`,
    );

    if (!context.forceRefresh && this.hasFreshTelemetryStream()) {
      this.logger.debug(
        "Fleet Telemetry stream fresh — serving live pushed state without REST poll",
      );
      return this.getCachedState();
    }

    // Adapter errors (network failures, 5xx, auth expiry) propagate up to
    // VehicleManager, which reports them as a fetch error on the dashboard
    // and falls back to cached state. The "asleep, wake not justified" path
    // is not an error — it's expected behavior and stays silent.
    const wasOnline = this.lastKnownOnline;
    const isOnline = await this.checkVehicleOnline(
      context,
      !!context.forceRefresh,
    );

    const cameOnline = isOnline && !wasOnline;
    if (cameOnline || !isOnline || context.forceRefresh) {
      this.consecutiveOnlineUnpluggedFetches = 0;
    }
    const currentCached = this.getCachedState();
    const sleepAllowanceActive = isOnline &&
      currentCached !== null &&
      !currentCached.isPluggedIn &&
      this.consecutiveOnlineUnpluggedFetches >= MAX_FAST_UNPLUGGED_FETCHES;
    const cacheFresh = sleepAllowanceActive
      ? (Date.now() - this.lastFetchAtMs) < SLEEP_ALLOWANCE_UNPLUGGED_MS
      : this.strategy.isCacheFresh(
        context,
        currentCached,
        this.lastFetchAtMs,
      );
    const canUseCache = !context.forceRefresh && cacheFresh;
    const wakeReason = this.strategy.shouldWake(
      context,
      currentCached,
      this.lastWakeAtMs,
    );

    // 1. shouldWake() relies on cached.isPluggedIn to decide whether waking
    //    is worth $0.02. That cached value is only refreshed when the car
    //    is online, so we must constantly watch for the offline→online
    //    transition (free /vehicles probe) and immediately fetch fresh state
    //    when it happens — otherwise a plug-in event silently leaves the
    //    cache stale and shouldWake keeps skipping forever.
    if (cameOnline) {
      this.logger.info("Vehicle came online — refreshing state");
      return this.fetchAndCache(withSuffix(context, "transition"));
    }

    // 2. Cache fresh → use it
    if (canUseCache) {
      const age = Math.round((Date.now() - this.lastFetchAtMs) / 1000);
      this.logger.debug(`Cache fresh (age=${age}s) — returning cached state`);
      return this.getCachedState();
    }

    // 3. Online → fetch fresh
    if (isOnline) {
      this.logger.debug("Online with stale cache — fetching fresh state");
      return this.fetchAndCache(withSuffix(context, "request_vehicle_data"));
    }

    // 4. Asleep but worth waking → wake, then fetch
    if (wakeReason) {
      this.logger.info(
        `Asleep — waking to refresh state (reason=${wakeReason})`,
      );
      return this.wakeAndFetch(withSuffix(context, `wake:${wakeReason}`));
    }

    // 5. Asleep, not worth waking → return stale cache
    this.logger.debug(
      `Skip wake: battery=${this.cachedState?.batteryLevel}% limit=${this.cachedState?.chargeLimit}% schedule=${context.hasSchedule} solar=${context.hasSolar} blockout=${context.hasBlockout}`,
    );
    return this.getCachedState();
  }

  // ── Public: commands ──────────────────────────────────────────────────

  private isSolarControllerOrigin(ctx: CallContext): boolean {
    const solarTracking = ctx.origin.startsWith("controller:solar_tracking");
    const solarOnly = ctx.origin.startsWith("controller:vacation");
    return solarTracking || solarOnly;
  }

  private shouldArmSolarStart(ctx: CallContext): boolean {
    const state = this.cachedState;
    if (!state) return false;
    const stopped = !state.isCharging;
    const notAtMinimum = state.chargeAmps !== state.chargeAmpsMin;
    return stopped && notAtMinimum && this.isSolarControllerOrigin(ctx);
  }

  async startCharging(ctx: CallContext): Promise<boolean> {
    this.logger.debug(`startCharging origin=${ctx.origin}`);
    if (
      ctx.origin.startsWith("controller:") &&
      this.hasFreshTelemetryStream() &&
      this.detailedChargeState === "NoPower" &&
      Date.now() - this.lastDetailedChargeStateAtMs < NO_POWER_TELEMETRY_HOLD_MS
    ) {
      this.logger.info(
        "Deferring automatic charge_start while Fleet Telemetry reports NoPower (EVSE handshake)",
      );
      throw new Error("Charger handshake in progress (no_power)");
    }
    let safeStartRejected = false;
    const ok = await this.executeWithOnline(ctx, async () => {
      // VehicleManager can legitimately skip setChargeAmps when the cached
      // requested current already equals the engine target. Solar mode must
      // still never reuse that remembered current on a fresh start, so enforce
      // the hardware minimum again immediately before charge_start.
      if (this.shouldArmSolarStart(ctx) && this.cachedState) {
        const safeAmps = this.cachedState.chargeAmpsMin;
        this.logger.info(
          `Solar start — pre-arming ${safeAmps}A before charge_start`,
        );
        const armed = await this.adapter.setChargeAmps(
          safeAmps,
          withSuffix(ctx, "safe-start"),
        );
        if (!armed) {
          safeStartRejected = true;
          return false;
        }
        this.cachedState = {
          ...this.cachedState,
          chargeAmps: safeAmps,
        };
        this.markAwaitingPostCommandTelemetry();
      }

      return await this.adapter.startCharging(ctx);
    });

    if (safeStartRejected) {
      await this.refreshCacheAfterRejection(
        withSuffix(ctx, "safe-start-reject"),
      );
      return false;
    }

    if (ok && this.cachedState) {
      // Keep the UI responsive, but do not pretend this is fresh telemetry.
      // When Fleet Telemetry is connected, wait up to 15s for the live push
      // before falling back to a REST vehicle_data fetch.
      this.cachedState = {
        ...this.cachedState,
        isCharging: true,
      };
      this.markAwaitingPostCommandTelemetry();
      this.logger.debug(
        "startCharging accepted — awaiting telemetry confirmation",
      );
    } else if (!ok) {
      await this.refreshCacheAfterRejection(withSuffix(ctx, "post-reject"));
    }
    return ok;
  }

  private markStoppedInCache(): void {
    if (!this.cachedState) return;
    this.cachedState = {
      ...this.cachedState,
      isCharging: false,
      chargePowerKw: 0,
      chargeAmps: 0,
      chargeAmpsActual: 0,
    };
    this.markAwaitingPostCommandTelemetry();
  }

  async stopCharging(ctx: CallContext): Promise<boolean> {
    this.logger.debug(`stopCharging origin=${ctx.origin}`);
    const isAutoController = ctx.origin.startsWith("controller:");

    // A sleeping Tesla is never actively charging. For automatic controller
    // stop loops (e.g. vacation/mode_stop/vehicle_unavailable), check online
    // status without waking so we never spend $0.02 waking a sleeping car just
    // to send charge_stop.
    if (isAutoController && !this.hasRecentOnlineConfirmation()) {
      this.throwIfApiBlocked(false);
      let isOnline = false;
      try {
        isOnline = await this.adapter.isVehicleOnline(withSuffix(ctx, "pre"));
        const now = Date.now();
        this.lastOnlineCheckAtMs = now;
        this.lastOnlineCheckError = null;
        this.clearApiBlock();
        if (isOnline) {
          this.markOnlineConfirmed(now);
        } else {
          this.clearOnlineConfirmation();
        }
      } catch (error) {
        this.lastOnlineCheckAtMs = Date.now();
        const err = error instanceof Error ? error : new Error(String(error));
        this.lastOnlineCheckError = err;
        this.recordApiError(err);
        throw error;
      }
      if (!isOnline) {
        this.logger.info(
          "Vehicle is already offline or asleep — marking stopped without waking",
        );
        this.markStoppedInCache();
        return true;
      }
    }

    let ok = false;
    try {
      ok = await this.executeWithOnline(
        ctx,
        () => this.adapter.stopCharging(ctx),
        { allowWakeOnRetry: !isAutoController },
      );
    } catch (error) {
      this.recordApiError(error);
      if (isOfflineOrAsleepError(error)) {
        this.clearOnlineConfirmation();
        this.markStoppedInCache();
        if (isAutoController) {
          this.logger.info(
            "stopCharging reported vehicle offline or asleep — treating as stopped",
          );
          return true;
        }
      }
      throw error;
    }

    if (ok && this.cachedState) {
      this.markStoppedInCache();
      this.logger.debug("stopCharging accepted — telemetry refresh required");
    } else if (!ok) {
      await this.refreshCacheAfterRejection(withSuffix(ctx, "post-reject"));
    }
    return ok;
  }

  private isSolarStartupCommand(ctx: CallContext): boolean {
    const stopped = this.cachedState?.isCharging === false;
    return stopped && this.isSolarControllerOrigin(ctx);
  }

  private shouldPreArmSafeStart(percent: number): boolean {
    const state = this.cachedState;
    if (!state) return false;
    const stopped = !state.isCharging;
    const increasingLimit = percent > state.chargeLimit;
    const notAtMinimum = state.chargeAmps !== state.chargeAmpsMin;
    return stopped && increasingLimit && notAtMinimum;
  }

  async setChargeAmps(amps: number, ctx: CallContext): Promise<boolean> {
    const isSolarStartup = this.isSolarStartupCommand(ctx);
    const effectiveAmps = isSolarStartup && this.cachedState
      ? this.cachedState.chargeAmpsMin
      : amps;

    if (effectiveAmps !== amps) {
      this.logger.info(
        `Solar startup requested ${amps}A — arming safe start at ${effectiveAmps}A first`,
      );
    }
    this.logger.debug(
      `setChargeAmps amps=${effectiveAmps} origin=${ctx.origin}`,
    );
    const ok = await this.executeWithOnline(
      ctx,
      () => this.adapter.setChargeAmps(effectiveAmps, ctx),
    );
    if (ok && this.cachedState) {
      // chargeAmps is intentionally the controller target: the pure solar
      // engine and its debounce logic already use it that way. Do not alter
      // chargeAmpsActual, chargePowerKw, ETA or lastUpdated here — those are
      // live telemetry and must only change after vehicle_data is fetched.
      this.cachedState = {
        ...this.cachedState,
        chargeAmps: effectiveAmps,
      };
      this.markAwaitingPostCommandTelemetry();
      this.logger.debug(
        `setChargeAmps accepted — target=${effectiveAmps}A, live telemetry unchanged`,
      );
    } else if (!ok) {
      await this.refreshCacheAfterRejection(withSuffix(ctx, "post-reject"));
    }
    return ok;
  }

  async setChargeLimit(percent: number, ctx: CallContext): Promise<boolean> {
    this.logger.debug(`setChargeLimit percent=${percent} origin=${ctx.origin}`);
    await this.ensureOnline(withSuffix(ctx, "pre"));

    let ok = false;
    try {
      // Raising the limit can make a Tesla resume charging immediately using
      // the last current stored by the car. Pre-arm the hardware minimum first
      // while stopped so a 90→91% change cannot restart at a stale 20A/32A and
      // import from the grid before the solar controller gets its next turn.
      if (this.shouldPreArmSafeStart(percent) && this.cachedState) {
        const safeAmps = this.cachedState.chargeAmpsMin;
        this.logger.info(
          `Charge limit increase while stopped — pre-arming ${safeAmps}A before ${percent}% limit`,
        );
        const armed = await this.adapter.setChargeAmps(
          safeAmps,
          withSuffix(ctx, "safe-start"),
        );
        if (!armed) {
          await this.refreshCacheAfterRejection(
            withSuffix(ctx, "safe-start-reject"),
          );
          return false;
        }
        this.cachedState = {
          ...this.cachedState,
          chargeAmps: safeAmps,
        };
        this.markAwaitingPostCommandTelemetry();
      }

      ok = await this.adapter.setChargeLimit(percent, ctx);
    } catch (error) {
      this.recordApiError(error);
      throw error;
    }
    if (ok && this.cachedState) {
      this.cachedState = {
        ...this.cachedState,
        chargeLimit: percent,
      };
      this.markAwaitingPostCommandTelemetry();
      this.logger.debug(
        `setChargeLimit accepted — target=${percent}%, awaiting telemetry confirmation`,
      );
    } else if (!ok) {
      await this.refreshCacheAfterRejection(withSuffix(ctx, "post-reject"));
    }
    return ok;
  }

  /** Command was rejected by the vehicle (e.g. `is_charging` on charge_start).
   *  Cached state is out of sync with reality — pull fresh vehicle_data so the
   *  next decision loop sees the truth and doesn't retry the same command.
   *  Costs $0.002 per rejection, bounded by VehicleManager's command backoff. */
  private async refreshCacheAfterRejection(ctx: CallContext): Promise<void> {
    try {
      await this.fetchAndCache(ctx);
      this.logger.info(
        "Refreshed vehicle_data after command rejection — cache resynced",
      );
    } catch (e) {
      this.logger.warn("Failed to refresh vehicle_data after rejection", e);
    }
  }

  private throwIfApiBlocked(force: boolean): void {
    if (!force && this.apiBlockedUntilMs > Date.now() && this.apiBlockedError) {
      throw this.apiBlockedError;
    }
  }

  private clearApiBlock(): void {
    this.apiBlockedUntilMs = 0;
    this.apiBlockedError = null;
  }

  private recordApiError(error: unknown): void {
    const err = error instanceof Error ? error : new Error(String(error));
    if (isQuotaOrAuthError(error)) {
      this.apiBlockedUntilMs = Date.now() + QUOTA_OR_AUTH_BACKOFF_MS;
      this.apiBlockedError = err;
      this.clearOnlineConfirmation();
      // Prevent controller from issuing endless vehicle_unavailable:stop calls
      // every 4s while the Tesla developer account is disabled by quota.
      this.markStoppedInCache();
    } else if (isRateLimitError(error)) {
      this.apiBlockedUntilMs = Date.now() + RATE_LIMIT_BACKOFF_MS;
      this.apiBlockedError = err;
    } else if (isSoftwareUpdateError(error)) {
      this.apiBlockedUntilMs = Date.now() + SOFTWARE_UPDATE_BACKOFF_MS;
      this.apiBlockedError = err;
      this.clearOnlineConfirmation();
    } else if (isOfflineOrAsleepError(error)) {
      this.clearOnlineConfirmation();
    }
  }

  private markOnlineConfirmed(now = Date.now()): void {
    this.lastKnownOnline = true;
    this.lastOnlineCheckAtMs = now;
    this.lastConfirmedOnlineAtMs = now;
  }

  private clearOnlineConfirmation(): void {
    this.lastKnownOnline = false;
    this.lastConfirmedOnlineAtMs = null;
  }

  private hasRecentOnlineConfirmation(now = Date.now()): boolean {
    return (
      this.lastKnownOnline &&
      this.lastConfirmedOnlineAtMs !== null &&
      now - this.lastConfirmedOnlineAtMs < COMMAND_ONLINE_FAST_PATH_MS
    );
  }

  private async executeWithOnline(
    ctx: CallContext,
    operation: () => Promise<boolean>,
    options: { allowWakeOnRetry?: boolean } = {},
  ): Promise<boolean> {
    this.throwIfApiBlocked(false);
    if (!this.hasRecentOnlineConfirmation()) {
      await this.ensureOnline(withSuffix(ctx, "pre"));
      try {
        const ok = await operation();
        if (ok) this.markOnlineConfirmed();
        return ok;
      } catch (error) {
        this.recordApiError(error);
        throw error;
      }
    }

    try {
      const ok = await operation();
      if (ok) this.markOnlineConfirmed();
      return ok;
    } catch (error) {
      this.recordApiError(error);
      if (
        isQuotaOrAuthError(error) ||
        isRateLimitError(error) ||
        isSoftwareUpdateError(error) ||
        isNoPowerError(error) ||
        (options.allowWakeOnRetry === false && isOfflineOrAsleepError(error))
      ) {
        throw error;
      }
      this.logger.debug(
        "Fast-path command failed; verifying online status and retrying once",
        error,
      );
      this.clearOnlineConfirmation();
      await this.ensureOnline(withSuffix(ctx, "pre-retry"));
      try {
        const retriedOk = await operation();
        if (retriedOk) this.markOnlineConfirmed();
        return retriedOk;
      } catch (retryError) {
        this.recordApiError(retryError);
        throw retryError;
      }
    }
  }

  /** Ensure the vehicle is online before sending a command. Always does a
   *  cheap online check (free) — `lastKnownOnline` can be minutes stale for
   *  dashboard-initiated commands, so we can't trust it. If the check says
   *  offline, wake and retry. User-initiated commands bypass wake cooldown,
   *  whereas automatic `controller:` commands respect WAKE_COOLDOWN_MS so a
   *  power-limit or schedule loop cannot burn $0.02 wakes repeatedly. */
  private async ensureOnline(ctx: CallContext): Promise<void> {
    this.throwIfApiBlocked(false);
    let isOnline = false;
    try {
      isOnline = await this.adapter.isVehicleOnline(ctx);
      this.lastOnlineCheckAtMs = Date.now();
      this.lastOnlineCheckError = null;
      this.clearApiBlock();
    } catch (error) {
      this.lastOnlineCheckAtMs = Date.now();
      const err = error instanceof Error ? error : new Error(String(error));
      this.lastOnlineCheckError = err;
      this.recordApiError(err);
      throw error;
    }
    if (isOnline) {
      this.markOnlineConfirmed();
      return;
    }
    this.clearOnlineConfirmation();
    if (
      ctx.origin.startsWith("controller:") &&
      this.lastWakeAtMs > 0 &&
      (Date.now() - this.lastWakeAtMs) < WAKE_COOLDOWN_MS
    ) {
      throw new Error(
        "Wake cooldown active — skipping automatic wake before command",
      );
    }
    this.logger.info("Waking vehicle before command");
    this.lastWakeAtMs = Date.now();
    let woke = false;
    try {
      woke = await this.adapter.wakeVehicle(withSuffix(ctx, "wake"));
    } catch (error) {
      this.recordApiError(error);
      throw error;
    }
    if (!woke) {
      throw new Error("wakeVehicle rejected by vehicle");
    }
    this.markOnlineConfirmed();
  }

  // ── Private: I/O ──────────────────────────────────────────────────────

  /** Free online check via /vehicles endpoint ($0). Debounced for the
   *  polling path so high-frequency callers don't burn Tesla rate-limit
   *  quota. Pass `force=true` for user-initiated refreshes that need
   *  truth immediately (commands bypass this method entirely). */
  private async checkVehicleOnline(
    ctx: CallContext,
    force: boolean,
  ): Promise<boolean> {
    this.throwIfApiBlocked(force);
    const since = Date.now() - this.lastOnlineCheckAtMs;
    if (!force && since < ONLINE_CHECK_DEBOUNCE_MS) {
      if (this.lastOnlineCheckError) {
        throw this.lastOnlineCheckError;
      }
      this.logger.debug(
        `Online check debounced (${since}ms < ${ONLINE_CHECK_DEBOUNCE_MS}ms)`,
      );
      return this.lastKnownOnline;
    }
    try {
      const isOnline = await this.adapter.isVehicleOnline(ctx);
      const now = Date.now();
      this.lastOnlineCheckAtMs = now;
      this.lastOnlineCheckError = null;
      this.clearApiBlock();
      if (isOnline) {
        this.markOnlineConfirmed(now);
      } else {
        this.clearOnlineConfirmation();
      }
      return isOnline;
    } catch (error) {
      this.lastOnlineCheckAtMs = Date.now();
      const err = error instanceof Error ? error : new Error(String(error));
      this.lastOnlineCheckError = err;
      this.recordApiError(err);
      throw error;
    }
  }

  /** Fetch vehicle data from the adapter and update the cache ($0.002). */
  private async fetchAndCache(
    ctx: CallContext,
  ): Promise<AdapterVehicleChargeState | null> {
    this.throwIfApiBlocked(false);
    let state: AdapterVehicleChargeState;
    try {
      state = await this.adapter.getChargeState(ctx);
      this.clearApiBlock();
    } catch (error) {
      this.recordApiError(error);
      throw error;
    }
    state.lastUpdated = new Date().toISOString();

    const now = Date.now();
    this.lastFetchAtMs = now;
    this.pendingCommandTelemetrySinceMs = null;
    this.detailedChargeState = null;
    this.lastDetailedChargeStateAtMs = 0;
    if (state.isOnline) {
      this.markOnlineConfirmed(now);
      if (!state.isPluggedIn) {
        this.consecutiveOnlineUnpluggedFetches++;
      } else {
        this.consecutiveOnlineUnpluggedFetches = 0;
      }
    } else {
      this.clearOnlineConfirmation();
      this.consecutiveOnlineUnpluggedFetches = 0;
    }
    const { isOnline: _isOnline, ...rest } = state;
    this.cachedState = rest;
    const appearance = { ...this.appearance, ...readAppearance(state) };
    if (JSON.stringify(appearance) !== JSON.stringify(this.appearance)) {
      try {
        await this.appearanceStore?.save(appearance);
        this.appearance = appearance;
      } catch (error) {
        this.logger.debug("Could not persist vehicle appearance", error);
      }
    }

    return this.getCachedState();
  }

  /** Wake the vehicle ($0.02), then fetch fresh state. */
  private async wakeAndFetch(
    ctx: CallContext,
  ): Promise<AdapterVehicleChargeState | null> {
    this.throwIfApiBlocked(false);
    this.logger.info("Waking vehicle");
    this.lastWakeAtMs = Date.now();

    let woke = false;
    try {
      woke = await this.adapter.wakeVehicle(ctx);
      this.clearApiBlock();
    } catch (error) {
      this.recordApiError(error);
      throw error;
    }
    if (!woke) {
      this.logger.warn("Wake failed");
      return null;
    }

    this.markOnlineConfirmed();
    return this.fetchAndCache(withSuffix(ctx, "request_vehicle_data"));
  }
}

function getStatusCode(error: unknown): number | null {
  if (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof (error as { statusCode: unknown }).statusCode === "number"
  ) {
    return (error as { statusCode: number }).statusCode;
  }
  return null;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isQuotaOrAuthError(error: unknown): boolean {
  const status = getStatusCode(error);
  if (status === 401 || status === 403) return true;
  return /EXCEEDED_LIMIT|account disabled|billing limit|authentication expired|rejected the request/i
    .test(getErrorMessage(error));
}

function isRateLimitError(error: unknown): boolean {
  const status = getStatusCode(error);
  if (status === 429) return true;
  return /Too many requests|rate limit/i.test(getErrorMessage(error));
}

function isSoftwareUpdateError(error: unknown): boolean {
  return /software_update_in_progress/i.test(getErrorMessage(error));
}

function isNoPowerError(error: unknown): boolean {
  return /\bno_power\b/i.test(getErrorMessage(error));
}

function isOfflineOrAsleepError(error: unknown): boolean {
  const status = getStatusCode(error);
  if (status === 540) return true;
  return /offline or asleep|deep sleep/i.test(getErrorMessage(error));
}

function withSuffix(ctx: CallContext, suffix: string): CallContext {
  return { ...ctx, origin: `${ctx.origin}:${suffix}` };
}
