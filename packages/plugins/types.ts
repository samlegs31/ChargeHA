import type { AnyRouter } from "@trpc/server";
import type { Hono } from "hono";
import type { SectionDef } from "@chargeha/shared/configSections";
import type {
  AdapterVehicleChargeState,
  CallContext,
  EnergySourceAdapter,
} from "@chargeha/shared";
import type { VehicleRow } from "@chargeha/server/db/types";

// ── Health Check Types ──────────────────────────────────────────────────────

export interface HealthCheckResult {
  status: "ok" | "error" | "timeout";
  message?: string;
}

export interface PluginHealthCheck {
  name: string;
  timeoutMs?: number;
  /** User-facing warning title shown when this check fails. */
  warningTitle?: string;
  /** User-facing warning message shown when this check fails. */
  warningMessage?: string;
  run(): Promise<HealthCheckResult>;
}

// ── Tunnel Route Types ──────────────────────────────────────────────────────

/** A route registered by a plugin on the tunnel middleware server. */
export interface PluginTunnelRoute {
  path: string;
  /** Custom handler for this route. */
  handler?: (req: Request) => Response | Promise<Response>;
  /** If true, proxy the request to the main ChargeHA server at the same path. */
  proxy?: boolean;
}

// ── Base Plugin Interface ───────────────────────────────────────────────────

/** Static identity + config + lifecycle shared by all plugin types. */
export interface BasePlugin {
  readonly id: string;
  readonly displayName: string;
  readonly configDef: SectionDef;
  readonly secretKeys: readonly string[];
  getRouter(): AnyRouter | null;
  /** Health checks surfaced as dashboard warnings when they fail. Checks
   *  should self-guard on "am I configured" so unconfigured plugins stay
   *  silent. Return [] when the plugin has nothing to report. */
  getHealthChecks(): PluginHealthCheck[];
  /** Await any in-flight startup work and release resources. */
  shutdown(): Promise<void>;
}

// ── Vehicle Plugin ──────────────────────────────────────────────────────────

/**
 * Result returned when a vehicle integration can import archived charging
 * sessions. The host only needs generic diagnostics; source-specific parsing
 * and authentication stay inside the owning plugin.
 */
export interface VehicleChargingHistoryImportResult {
  insertedRows: number;
  skippedRows: number;
  duplicateRows: number;
  overlapRows: number;
  sessionsRead: number;
  sessionsMatched: number;
  sessionsSkipped: number;
  intervalsBuilt: number;
  chargedWh: number;
  truncated: boolean;
  coverage: {
    rowCount: number;
    firstStartTimeLocal: string | null;
    lastStartTimeLocal: string | null;
    chargedWh: number;
  };
}

/**
 * A vehicle plugin (e.g. Tesla, Simulated). Takes `PluginDependencies` in
 * its constructor and kicks off async startup internally — no separate
 * `initialize(deps)` call, no separate instance wrapper.
 */
export interface CommandStatus {
  commandsDisabled: boolean;
  reason: string | null;
}

export type DetailedChargeState =
  | "Disconnected"
  | "NoPower"
  | "Starting"
  | "Charging"
  | "Complete"
  | "Stopped"
  | "Unknown";

export interface VehicleTelemetryUpdate {
  receivedAtMs: number;
  connected?: boolean;
  detailedChargeState?: DetailedChargeState;
  batteryLevel?: number;
  chargeLimit?: number;
  chargeAmpsActual?: number;
  chargeAmpsRequested?: number;
  chargeAmpsMax?: number;
  acChargingPowerKw?: number;
  chargerVoltage?: number;
  chargerPhases?: number;
  chargePortOpen?: boolean;
  minutesToFull?: number;
  energyAddedKwh?: number;
  latitude?: number;
  longitude?: number;
}

export interface VehicleTelemetryFieldConfig {
  interval_seconds: number;
  minimum_delta?: number;
  resend_interval_seconds?: number;
}

export interface VehicleTelemetryStreamSpec {
  hostname: string;
  port: number;
  ca: string;
  exp: number;
  fields: Record<string, VehicleTelemetryFieldConfig>;
}

export interface VehicleTelemetrySyncStatus {
  vehicleId: string;
  keyPaired: boolean;
  synced: boolean;
  configured: boolean;
  limitReached: boolean;
  error?: string;
}

export interface VehiclePlugin extends BasePlugin {
  readonly settingsComponentKey: string | null;
  createMiddleware(row: VehicleRow): Promise<VehicleMiddleware>;
  getHttpRoutes(): Hono | null;
  getTunnelRoutes(): PluginTunnelRoute[];
  /** Whether this plugin's vehicles can accept commands right now, with a
   *  user-facing reason when they can't. */
  getCommandStatus(): Promise<CommandStatus>;
  /** Optional archive import. Vehicle identity is the host vehicle id; a
   *  plugin may map that id to its own stable identifier such as a VIN. */
  importChargingHistory?(
    vehicleId: string,
    from: string,
    to: string,
  ): Promise<VehicleChargingHistoryImportResult>;
  /** Optional cloud-only Fleet Telemetry stream configuration sync (never wakes vehicles). */
  syncFleetTelemetry?(
    spec: VehicleTelemetryStreamSpec,
  ): Promise<VehicleTelemetrySyncStatus[]>;
}

// ── Vehicle Middleware ──────────────────────────────────────────────────────

/** Context passed to the middleware so it can make cost-aware decisions
 *  about caching, online checks, and wakes. Extends CallContext so logs
 *  inherit the caller's origin + traceId. */
export interface VehicleRequestContext extends CallContext {
  hasSolar: boolean;
  /** Panels are producing, even if usable surplus is still insufficient. */
  hasDaylight?: boolean;
  hasSchedule: boolean;
  hasBlockout: boolean;
  /** Last known home status. Automatic wakes must be suppressed when false;
   *  null/undefined means location has not been established yet. */
  isHome?: boolean | null;
  scheduleChargeLimitPct?: number | null;
  /** When true, skip cache and wake if needed. Used for user-initiated
   *  refresh/wake commands from the dashboard. */
  forceRefresh?: boolean;
}

/** Wraps a VehicleAdapter with caching, debouncing, and cost-aware API
 *  decisions. Each plugin provides its own implementation (e.g.
 *  TeslaVehicleMiddleware optimises for the Tesla Fleet API cost model).
 *  The middleware is a pure data + command layer — no event emission,
 *  no transition detection. VehicleManager handles events. */
export interface VehicleMiddleware {
  /** Request vehicle state. The middleware decides whether to serve from
   *  cache, do a cheap online check, fetch fresh data, or wake the car
   *  based on context and its internal cost model. */
  requestState(
    context: VehicleRequestContext,
  ): Promise<AdapterVehicleChargeState | null>;

  /** Return the last cached state without triggering any API calls. */
  getCachedState(): AdapterVehicleChargeState | null;

  /** Seed cached state from historical data (e.g. controller logs on
   *  startup) so the dashboard shows values while the car is asleep.
   *  No-op if cache already has data. */
  seedState(state: AdapterVehicleChargeState): void;

  /** Optional real-time push update from Fleet Telemetry (never triggers REST
   *  calls or wakes). Returns the updated cached state when live state changed
   *  or refreshed, or null when ignored/incomplete. */
  applyTelemetryUpdate?(
    update: VehicleTelemetryUpdate,
  ): AdapterVehicleChargeState | null;

  /** Whether the vehicle responded as online on the last request. */
  readonly online: boolean;

  /** Start charging. Wakes the vehicle internally if asleep. */
  startCharging(ctx: CallContext): Promise<boolean>;

  /** Stop charging. */
  stopCharging(ctx: CallContext): Promise<boolean>;

  /** Set charging amperage. Wakes the vehicle internally if asleep. */
  setChargeAmps(amps: number, ctx: CallContext): Promise<boolean>;

  /** Set the battery charge limit when supported by the vehicle plugin. */
  setChargeLimit?(percent: number, ctx: CallContext): Promise<boolean>;
}

// ── Energy Plugin ───────────────────────────────────────────────────────────

/**
 * An energy plugin (e.g. Fronius Local, Fronius Cloud). Takes
 * `PluginDependencies` in its constructor. Exposes `createAdapter()` which
 * returns the active adapter after reading current config.
 */
export interface EnergyPlugin extends BasePlugin {
  readonly vendor: string;
  readonly settingsComponentKey: string | null;
  /** Build the energy adapter from current config. Called by
   *  EnergyAdapterManager during initial setup and on reconfigure. */
  createAdapter(): Promise<EnergySourceAdapter>;
}
