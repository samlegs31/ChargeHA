/// <reference lib="deno.ns" />
import { haversineMetres, parseHomeCoords } from "@chargeha/shared/geo";
import type {
  VehicleTelemetryStreamSpec,
  VehicleTelemetrySyncStatus,
} from "@chargeha/plugins/types";
import type { AppDatabase } from "../../db/AppDatabase.ts";
import type { Logger } from "../../lib/Logger.ts";
import type { VehiclePluginRegistry } from "../../bootstrap/VehiclePluginRegistry.ts";
import type { VehicleManager } from "../VehicleManager.ts";
import { type DoorBirdClient, DoorBirdError } from "./DoorBirdClient.ts";
import {
  type NormalizedGear,
  TelemetryMqttReceiver,
  type TelemetrySignalEvent,
} from "./TelemetryMqttReceiver.ts";

export type VehicleGateState =
  | "HOME_PARKED"
  | "LEAVING"
  | "AWAY"
  | "ARRIVING";

export type GateTriggerReason = "departure" | "arrival" | "manual";

export interface GateTriggerEvent {
  timestamp: string;
  vehicleId: string | null;
  vehicleName: string;
  reason: GateTriggerReason;
  dryRun: boolean;
  distanceM?: number | null;
  speedKmh?: number | null;
  durationMs?: number | null;
}

export interface VehicleGateRuntime {
  vehicleId: string;
  state: VehicleGateState;
  gear: NormalizedGear | null;
  latitude: number | null;
  longitude: number | null;
  distanceM: number | null;
  lastApproachDeltaM: number | null;
  speedKmh: number | null;
  speedUpdatedAtMs: number | null;
  locationInitialized: boolean;
  connected: boolean;
  leavingParkedSinceMs: number | null;
  lastSignalAt: string | null;
  lastPersistedLat?: number | null;
  lastPersistedLon?: number | null;
  lastPersistedCoordsAtMs?: number;
}

interface PersistedGateStateV1 {
  version: 1;
  enabled: boolean;
  lastTriggeredAtMs: number | null;
  lastTrigger: GateTriggerEvent | null;
  recentTriggers?: GateTriggerEvent[];
  vehicles: Record<
    string,
    {
      state: VehicleGateState;
      gear: NormalizedGear | null;
      latitude: number | null;
      longitude: number | null;
      distanceM: number | null;
      locationInitialized: boolean;
      leavingParkedSinceMs?: number | null;
      lastSignalAt: string | null;
    }
  >;
}

export interface GateVehicleStatusView {
  vehicleId: string;
  name: string;
  state: VehicleGateState;
  atHome: boolean;
  gear: NormalizedGear | null;
  distanceM: number | null;
  connected: boolean;
  keyPaired: boolean | null;
  telemetryConfigured: boolean | null;
  lastSignalAt: string | null;
}

export interface GateStatusView {
  enabled: boolean;
  dryRun: boolean;
  doorbirdConfigured: boolean;
  cooldownSeconds: number;
  cooldownRemainingSeconds: number;
  lastTrigger: GateTriggerEvent | null;
  recentTriggers: GateTriggerEvent[];
  vehicles: GateVehicleStatusView[];
}

export interface GateOpenAttemptResult {
  triggered: boolean;
  dryRun: boolean;
  cooldownRemainingSeconds: number;
  ignoredReason?: "disabled" | "cooldown";
  lastTrigger: GateTriggerEvent | null;
}

export interface GateAutomationOptions {
  dryRun?: boolean;
  homeRadiusM?: number;
  arriveRadiusM?: number;
  arriveAnticipationSeconds?: number;
  arriveMaxRadiusM?: number;
  awayRadiusM?: number;
  arriveMinSpeedKmh?: number;
  cooldownSeconds?: number;
  homeCoordsOverride?: { lat: number; lng: number } | null;
  gateCoordsOverride?: { lat: number; lng: number } | null;
  parkingCoordsOverride?: { lat: number; lng: number } | null;
  mqttEnabled?: boolean;
  mqttHostname?: string;
  mqttPort?: number;
  mqttTopicBase?: string;
  mqttUsername?: string;
  mqttPassword?: string;
  telemetryPublicHost?: string;
  telemetryPublicPort?: number;
  telemetryCaPem?: string;
  now?: () => number;
}

const PERSISTED_STATE_KEY = "runtime.gate_state_v1";
const ABORTED_DEPARTURE_PARK_MS = 120_000;
const TELEMETRY_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;
const VEHICLE_CACHE_TTL_MS = 30_000;
const MAX_RECENT_TRIGGERS = 20;
const APPROACH_MIN_DECREASE_M = 2;
const SPEED_ANTICIPATION_FRESH_MS = 15_000;
// Steady-state GPS packets within awayRadiusM (now 1 Hz) do not need to write
// SQLite every second when the car is stationary or has not changed state.
const STEADY_LOCATION_PERSIST_INTERVAL_MS = 30_000;
const STEADY_LOCATION_PERSIST_MIN_MOVE_M = 5;

function parsePositiveNumber(
  raw: string | undefined,
  fallback: number,
): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function formatTriggerReasonFr(reason: GateTriggerReason): string {
  switch (reason) {
    case "departure":
      return "départ";
    case "arrival":
      return "arrivée";
    case "manual":
      return "ouverture manuelle";
  }
}

function isValidVehicleGateState(val: unknown): val is VehicleGateState {
  return val === "HOME_PARKED" || val === "LEAVING" || val === "AWAY" ||
    val === "ARRIVING";
}

function isValidGear(val: unknown): val is NormalizedGear {
  return val === "P" || val === "R" || val === "N" || val === "D";
}

export class GateAutomationService {
  private readonly dryRun: boolean;
  private readonly homeRadiusM: number;
  private readonly arriveRadiusM: number;
  private readonly arriveAnticipationSeconds: number;
  private readonly arriveMaxRadiusM: number;
  private readonly awayRadiusM: number;
  private readonly arriveMinSpeedKmh: number;
  private readonly cooldownMs: number;
  private readonly homeCoordsOverride: { lat: number; lng: number } | null;
  private readonly gateCoordsOverride: { lat: number; lng: number } | null;
  private readonly parkingCoordsOverride: { lat: number; lng: number } | null;
  private readonly now: () => number;

  private enabled = true;
  private lastTriggeredAtMs: number | null = null;
  private lastTrigger: GateTriggerEvent | null = null;
  private recentTriggers: GateTriggerEvent[] = [];
  private readonly vehicles = new Map<string, VehicleGateRuntime>();
  private readonly telemetrySyncByVin = new Map<
    string,
    VehicleTelemetrySyncStatus
  >();

  private mqttReceiver: TelemetryMqttReceiver | null = null;
  private syncTimer: ReturnType<typeof setInterval> | null = null;
  private initialSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private persistChain: Promise<void> = Promise.resolve();
  private initialized = false;
  private teslaVehicleCache: Map<string, string> | null = null;
  private teslaVehicleCacheAtMs = 0;

  constructor(
    private readonly db: AppDatabase,
    private readonly vehicleManager: VehicleManager,
    private readonly vehicleRegistry: VehiclePluginRegistry,
    private readonly doorBirdClient: DoorBirdClient,
    private readonly logger: Logger,
    private readonly options: GateAutomationOptions = {},
  ) {
    // Fail-safe default: GATE_DRY_RUN is true unless explicitly set to "false".
    this.dryRun = options.dryRun ??
      (Deno.env.get("GATE_DRY_RUN")?.toLowerCase() !== "false");
    this.homeRadiusM = options.homeRadiusM ??
      parsePositiveNumber(Deno.env.get("GATE_HOME_RADIUS_M"), 35);
    this.arriveRadiusM = options.arriveRadiusM ??
      parsePositiveNumber(Deno.env.get("GATE_ARRIVE_RADIUS_M"), 70);
    this.awayRadiusM = options.awayRadiusM ??
      parsePositiveNumber(Deno.env.get("GATE_AWAY_RADIUS_M"), 250);
    this.arriveAnticipationSeconds = options.arriveAnticipationSeconds ??
      parsePositiveNumber(
        Deno.env.get("GATE_ARRIVE_ANTICIPATION_SECONDS"),
        12,
      );
    const configuredMaxArrive = options.arriveMaxRadiusM ??
      parsePositiveNumber(Deno.env.get("GATE_ARRIVE_MAX_RADIUS_M"), 165);
    // Keep at least a 30 m hysteresis safety band below awayRadiusM.
    this.arriveMaxRadiusM = Math.max(
      this.arriveRadiusM,
      Math.min(
        configuredMaxArrive,
        Math.max(this.arriveRadiusM, this.awayRadiusM - 30),
      ),
    );
    this.arriveMinSpeedKmh = options.arriveMinSpeedKmh ??
      parsePositiveNumber(Deno.env.get("GATE_ARRIVE_MIN_SPEED_KMH"), 3);
    const cooldownSec = options.cooldownSeconds ??
      parsePositiveNumber(Deno.env.get("GATE_COOLDOWN_SECONDS"), 90);
    this.cooldownMs = Math.round(cooldownSec * 1000);
    this.homeCoordsOverride = options.homeCoordsOverride ??
      parseHomeCoords(
        Deno.env.get("GATE_HOME_LAT") ?? null,
        Deno.env.get("GATE_HOME_LON") ?? null,
      );
    this.gateCoordsOverride = options.gateCoordsOverride ??
      parseHomeCoords(
        Deno.env.get("GATE_PORTAL_LAT") ?? null,
        Deno.env.get("GATE_PORTAL_LON") ?? null,
      );
    this.parkingCoordsOverride = options.parkingCoordsOverride ??
      parseHomeCoords(
        Deno.env.get("GATE_PARKING_LAT") ?? null,
        Deno.env.get("GATE_PARKING_LON") ?? null,
      );
    this.now = options.now ?? (() => Date.now());
  }

  /**
   * Initialize state from SQLite without ever triggering any relay action,
   * start the internal Fleet Telemetry MQTT receiver, and schedule cloud config sync.
   */
  async start(): Promise<void> {
    await this.initFromDatabase();

    const mqttEnabled = this.options.mqttEnabled ??
      (Deno.env.get("GATE_TELEMETRY_MQTT_ENABLED")?.toLowerCase() !== "false");
    if (mqttEnabled) {
      const port = this.options.mqttPort ??
        parsePositiveNumber(Deno.env.get("GATE_TELEMETRY_MQTT_PORT"), 1883);
      const hostname = this.options.mqttHostname ??
        (Deno.env.get("GATE_TELEMETRY_BIND") ?? "0.0.0.0");
      const topicBase = this.options.mqttTopicBase ??
        (Deno.env.get("GATE_TELEMETRY_TOPIC_BASE") ?? "evsolar");
      const username = this.options.mqttUsername ??
        (Deno.env.get("GATE_TELEMETRY_MQTT_USER") ?? "");
      const password = this.options.mqttPassword ??
        (Deno.env.get("GATE_TELEMETRY_MQTT_PASSWORD") ?? "");

      try {
        this.mqttReceiver = new TelemetryMqttReceiver({
          hostname,
          port,
          topicBase,
          username,
          password,
          logger: this.logger,
          onSignal: (signal) => this.handleSignal(signal),
        });
        this.mqttReceiver.start();
      } catch (err) {
        this.mqttReceiver = null;
        this.logger.error(
          "Failed to start embedded Fleet Telemetry MQTT receiver:",
          err,
        );
      }
    }

    // Background Fleet Telemetry config check (cloud-only, zero vehicle wakes)
    this.initialSyncTimer = setTimeout(() => {
      this.initialSyncTimer = null;
      this.syncFleetTelemetry().catch((err) => {
        this.logger.warn("Initial Fleet Telemetry config sync skipped:", err);
      });
    }, 6_000);

    this.syncTimer = setInterval(() => {
      this.syncFleetTelemetry().catch((err) => {
        this.logger.warn("Periodic Fleet Telemetry config sync failed:", err);
      });
    }, TELEMETRY_SYNC_INTERVAL_MS);

    this.logger.info(
      `Gate automation initialized (enabled=${this.enabled}, dryRun=${this.dryRun}, home=${this.homeRadiusM}m, arrive=${this.arriveRadiusM}..${this.arriveMaxRadiusM}m@${this.arriveAnticipationSeconds}s, away=${this.awayRadiusM}m, cooldown=${
        Math.round(this.cooldownMs / 1000)
      }s)`,
    );
  }

  async stop(): Promise<void> {
    if (this.initialSyncTimer) {
      clearTimeout(this.initialSyncTimer);
      this.initialSyncTimer = null;
    }
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.mqttReceiver) {
      await this.mqttReceiver.stop();
      this.mqttReceiver = null;
    }
    await this.persistChain.catch(() => {});
  }

  get mqttBoundPort(): number | null {
    return this.mqttReceiver?.port ?? null;
  }

  /**
   * Load persisted gate state and seed any newly added vehicles from SQLite
   * historical coordinates so a container/Pi reboot never triggers a phantom opening.
   */
  async initFromDatabase(): Promise<void> {
    const zones = await this.resolveGeoZones();
    const rawPersisted = await this.db.getPluginConfig(PERSISTED_STATE_KEY);
    if (rawPersisted) {
      try {
        const parsed = JSON.parse(rawPersisted) as Partial<
          PersistedGateStateV1
        >;
        if (typeof parsed.enabled === "boolean") {
          this.enabled = parsed.enabled;
        }
        if (
          typeof parsed.lastTriggeredAtMs === "number" &&
          Number.isFinite(parsed.lastTriggeredAtMs)
        ) {
          this.lastTriggeredAtMs = parsed.lastTriggeredAtMs;
        }
        if (parsed.lastTrigger && typeof parsed.lastTrigger === "object") {
          this.lastTrigger = parsed.lastTrigger;
        }
        if (Array.isArray(parsed.recentTriggers)) {
          this.recentTriggers = parsed.recentTriggers
            .filter((item): item is GateTriggerEvent =>
              Boolean(
                item && typeof item === "object" &&
                  typeof item.timestamp === "string",
              )
            )
            .slice(0, MAX_RECENT_TRIGGERS);
        } else if (this.lastTrigger) {
          this.recentTriggers = [this.lastTrigger];
        }
        if (parsed.vehicles && typeof parsed.vehicles === "object") {
          for (const [vin, saved] of Object.entries(parsed.vehicles)) {
            if (!saved || typeof saved !== "object") continue;
            const lat = typeof saved.latitude === "number" &&
                Number.isFinite(saved.latitude)
              ? saved.latitude
              : null;
            const lon = typeof saved.longitude === "number" &&
                Number.isFinite(saved.longitude)
              ? saved.longitude
              : null;
            const dist = zones && lat !== null && lon !== null
              ? haversineMetres(zones.gate.lat, zones.gate.lng, lat, lon)
              : (typeof saved.distanceM === "number" &&
                  Number.isFinite(saved.distanceM)
                ? saved.distanceM
                : null);

            this.vehicles.set(vin, {
              vehicleId: vin,
              state: isValidVehicleGateState(saved.state)
                ? saved.state
                : (dist !== null && dist > this.awayRadiusM
                  ? "AWAY"
                  : "HOME_PARKED"),
              gear: isValidGear(saved.gear) ? saved.gear : null,
              latitude: lat,
              longitude: lon,
              distanceM: dist,
              lastApproachDeltaM: null,
              speedKmh: null,
              speedUpdatedAtMs: null,
              locationInitialized: Boolean(saved.locationInitialized) ||
                dist !== null,
              connected: false,
              leavingParkedSinceMs:
                typeof saved.leavingParkedSinceMs === "number" &&
                  Number.isFinite(saved.leavingParkedSinceMs)
                  ? saved.leavingParkedSinceMs
                  : null,
              lastSignalAt: typeof saved.lastSignalAt === "string"
                ? saved.lastSignalAt
                : null,
              lastPersistedLat: lat,
              lastPersistedLon: lon,
              lastPersistedCoordsAtMs: lat !== null && lon !== null
                ? this.now()
                : 0,
            });
          }
        }
      } catch (err) {
        this.logger.warn("Could not parse persisted gate state:", err);
      }
    }

    // Seed any configured Tesla vehicles not yet tracked in runtime.gate_state_v1
    const configuredRows = await this.db.getVehicles();
    for (const row of configuredRows) {
      if (row.adapterType !== "tesla") continue;
      if (this.vehicles.has(row.id)) continue;

      const historical = await this.readHistoricalVehiclePosition(row.id);
      if (
        historical?.latitude !== undefined &&
        historical?.longitude !== undefined &&
        historical.latitude !== null &&
        historical.longitude !== null
      ) {
        const dist = zones
          ? haversineMetres(
            zones.gate.lat,
            zones.gate.lng,
            historical.latitude,
            historical.longitude,
          )
          : null;
        const initialState: VehicleGateState =
          dist !== null && dist > this.awayRadiusM ? "AWAY" : "HOME_PARKED";
        this.vehicles.set(row.id, {
          vehicleId: row.id,
          state: initialState,
          gear: null,
          latitude: historical.latitude,
          longitude: historical.longitude,
          distanceM: dist,
          lastApproachDeltaM: null,
          speedKmh: null,
          speedUpdatedAtMs: null,
          locationInitialized: dist !== null,
          connected: false,
          leavingParkedSinceMs: null,
          lastSignalAt: null,
        });
      } else if (
        historical?.isHome !== null && historical?.isHome !== undefined
      ) {
        this.vehicles.set(row.id, {
          vehicleId: row.id,
          state: historical.isHome ? "HOME_PARKED" : "AWAY",
          gear: null,
          latitude: null,
          longitude: null,
          distanceM: null,
          lastApproachDeltaM: null,
          speedKmh: null,
          speedUpdatedAtMs: null,
          locationInitialized: false,
          connected: false,
          leavingParkedSinceMs: null,
          lastSignalAt: null,
        });
      } else {
        this.vehicles.set(row.id, {
          vehicleId: row.id,
          state: "HOME_PARKED",
          gear: null,
          latitude: null,
          longitude: null,
          distanceM: null,
          lastApproachDeltaM: null,
          speedKmh: null,
          speedUpdatedAtMs: null,
          locationInitialized: false,
          connected: false,
          leavingParkedSinceMs: null,
          lastSignalAt: null,
        });
      }
    }

    this.initialized = true;
  }

  private async readHistoricalVehiclePosition(
    vehicleId: string,
  ): Promise<
    {
      latitude: number | null;
      longitude: number | null;
      isHome: boolean | null;
    } | null
  > {
    // 1. Check live in-memory VehicleManager cache first
    try {
      const cached = await this.vehicleManager.getState(vehicleId);
      if (
        cached && cached.latitude !== null && cached.latitude !== undefined &&
        cached.longitude !== null && cached.longitude !== undefined
      ) {
        return {
          latitude: cached.latitude,
          longitude: cached.longitude,
          isHome: null,
        };
      }
    } catch {
      // Ignore in partial test mocks
    }

    // 2. Fallback to SQLite plugin_logs (latest vehicle_data GPS) & vehicle_charge_readings
    try {
      const driver = this.db.getDriver();
      const logRow = driver.prepare(
        "SELECT payload FROM plugin_logs WHERE message LIKE ? ORDER BY id DESC LIMIT 1",
      ).get(`%${vehicleId}/vehicle_data%`) as { payload?: string } | undefined;

      if (logRow?.payload) {
        const parsed = JSON.parse(logRow.payload);
        const drive = parsed?.response?.response?.drive_state;
        if (
          typeof drive?.latitude === "number" &&
          typeof drive?.longitude === "number"
        ) {
          return {
            latitude: drive.latitude,
            longitude: drive.longitude,
            isHome: null,
          };
        }
      }

      const readingRow = driver.prepare(
        "SELECT is_home FROM vehicle_charge_readings WHERE vehicle_id = ? AND is_home IS NOT NULL ORDER BY id DESC LIMIT 1",
      ).get(vehicleId) as { is_home?: number } | undefined;

      if (readingRow && typeof readingRow.is_home === "number") {
        return {
          latitude: null,
          longitude: null,
          isHome: readingRow.is_home === 1,
        };
      }
    } catch {
      // Ignore if raw driver unavailable in unit test mocks
    }
    return null;
  }

  /**
   * Resolve `{ gate, parking }` reference coordinates:
   * - `gate`: physical portal coordinates (used for arrival radius & AWAY hysteresis)
   * - `parking`: driveway/parking coordinates (used alongside `gate` for departure radius)
   * Both cleanly fall back to SQLite `home_latitude`/`home_longitude` when not overridden.
   */
  private async resolveGeoZones(): Promise<
    {
      gate: { lat: number; lng: number };
      parking: { lat: number; lng: number };
    } | null
  > {
    let baseHome = this.homeCoordsOverride;
    if (!baseHome) {
      const [lat, lng] = await Promise.all([
        this.db.getConfig("home_latitude"),
        this.db.getConfig("home_longitude"),
      ]);
      baseHome = parseHomeCoords(lat, lng);
    }
    const gate = this.gateCoordsOverride ?? baseHome;
    const parking = this.parkingCoordsOverride ?? baseHome ?? gate;
    if (!gate || !parking) return null;
    return { gate, parking };
  }

  private departureZoneDistanceM(
    v: VehicleGateRuntime,
    zones: {
      gate: { lat: number; lng: number };
      parking: { lat: number; lng: number };
    } | null,
  ): number | null {
    if (zones && v.latitude !== null && v.longitude !== null) {
      const dGate = haversineMetres(
        zones.gate.lat,
        zones.gate.lng,
        v.latitude,
        v.longitude,
      );
      const dParking = haversineMetres(
        zones.parking.lat,
        zones.parking.lng,
        v.latitude,
        v.longitude,
      );
      return Math.min(dGate, dParking);
    }
    return v.distanceM;
  }

  private ensureVehicleRuntime(vin: string): VehicleGateRuntime {
    let runtime = this.vehicles.get(vin);
    if (!runtime) {
      runtime = {
        vehicleId: vin,
        state: "HOME_PARKED",
        gear: null,
        latitude: null,
        longitude: null,
        distanceM: null,
        lastApproachDeltaM: null,
        speedKmh: null,
        speedUpdatedAtMs: null,
        locationInitialized: false,
        connected: false,
        leavingParkedSinceMs: null,
        lastSignalAt: null,
      };
      this.vehicles.set(vin, runtime);
    }
    return runtime;
  }

  private async loadTeslaVehicleMap(
    forceRefresh = false,
  ): Promise<Map<string, string>> {
    const nowMs = this.now();
    if (
      !forceRefresh &&
      this.teslaVehicleCache !== null &&
      nowMs - this.teslaVehicleCacheAtMs < VEHICLE_CACHE_TTL_MS
    ) {
      return this.teslaVehicleCache;
    }
    const rows = await this.db.getVehicles();
    const map = new Map<string, string>();
    for (const r of rows) {
      if (r.adapterType === "tesla") {
        map.set(r.id.toUpperCase(), r.name);
      }
    }
    this.teslaVehicleCache = map;
    this.teslaVehicleCacheAtMs = nowMs;
    return map;
  }

  private async resolveVehicleName(vin: string): Promise<string> {
    try {
      const upper = vin.toUpperCase();
      let map = await this.loadTeslaVehicleMap();
      if (!map.has(upper)) {
        map = await this.loadTeslaVehicleMap(true);
      }
      return map.get(upper) ?? vin;
    } catch {
      return vin;
    }
  }

  private async isConfiguredTeslaVin(vin: string): Promise<boolean> {
    try {
      const upper = vin.toUpperCase();
      let map = await this.loadTeslaVehicleMap();
      if (!map.has(upper)) {
        map = await this.loadTeslaVehicleMap(true);
      }
      return map.has(upper);
    } catch {
      return false;
    }
  }

  /**
   * Process an incoming real-time Fleet Telemetry signal (`Gear`, `Location`,
   * `VehicleSpeed`, or `connectivity`) without polling or waking any car.
   */
  async handleSignal(signal: TelemetrySignalEvent): Promise<void> {
    if (!this.initialized) {
      await this.initFromDatabase();
    }

    if (!(await this.isConfiguredTeslaVin(signal.vin))) {
      return;
    }

    const v = this.ensureVehicleRuntime(signal.vin);
    const nowMs = signal.receivedAtMs;
    const isoNow = new Date(nowMs).toISOString();

    if (signal.type === "connectivity") {
      v.connected = signal.connected;
      if (signal.connected) {
        v.lastSignalAt = isoNow;
      }
      await this.vehicleManager.ingestTelemetryUpdate?.(signal.vin, {
        receivedAtMs: nowMs,
        connected: signal.connected,
      });
      return;
    }

    v.connected = true;
    v.lastSignalAt = isoNow;

    if (signal.type === "charging") {
      await this.vehicleManager.ingestTelemetryUpdate?.(signal.vin, {
        receivedAtMs: nowMs,
        ...signal.update,
      });
      return;
    }

    if (signal.type === "location") {
      v.latitude = signal.latitude;
      v.longitude = signal.longitude;

      await this.vehicleManager.ingestTelemetryUpdate?.(signal.vin, {
        receivedAtMs: nowMs,
        latitude: signal.latitude,
        longitude: signal.longitude,
      });

      const zones = await this.resolveGeoZones();
      if (!zones) {
        this.logger.warn(
          "Gate automation skipped location update: home coordinates are not configured",
        );
        return;
      }

      const prevDist = v.distanceM;
      const dist = haversineMetres(
        zones.gate.lat,
        zones.gate.lng,
        signal.latitude,
        signal.longitude,
      );
      v.distanceM = Math.round(dist * 10) / 10;
      v.lastApproachDeltaM = prevDist !== null
        ? Math.round((prevDist - v.distanceM) * 10) / 10
        : null;

      // First-ever GPS fix for an unseeded vehicle: snap state silently without triggering
      if (!v.locationInitialized) {
        v.locationInitialized = true;
        v.state = dist > this.awayRadiusM ? "AWAY" : "HOME_PARKED";
        await this.persistState();
        return;
      }

      // Hysteresis: transition to AWAY strictly beyond awayRadiusM (default 250m)
      if (dist > this.awayRadiusM) {
        if (v.state !== "AWAY") {
          const name = await this.resolveVehicleName(signal.vin);
          this.logger.info(
            `${name}: ${v.state} -> AWAY (${
              Math.round(dist)
            } m > ${this.awayRadiusM} m)`,
          );
          v.state = "AWAY";
          v.leavingParkedSinceMs = null;
          await this.persistState();
        }
        return;
      }

      // Arrival trigger: AWAY -> ARRIVING with speed-adaptive ETA anticipation & approach check
      const effectiveArriveM = this.getEffectiveArriveRadiusM(v, nowMs);
      if (v.state === "AWAY" && dist <= effectiveArriveM) {
        if (
          this.isVehicleMoving(v, nowMs) &&
          this.isApproachingGate(prevDist, dist, effectiveArriveM)
        ) {
          const name = await this.resolveVehicleName(signal.vin);
          const etaLabel = this.formatArrivalEta(dist, v.speedKmh);
          this.logger.info(
            `${name}: AWAY -> ARRIVING (${
              Math.round(dist)
            } m <= ${effectiveArriveM} m${etaLabel}, gear=${
              v.gear ?? "?"
            }, speed=${v.speedKmh ?? 0} km/h)`,
          );
          v.state = "ARRIVING";
          if (this.enabled) {
            await this.attemptTrigger({
              vehicleId: signal.vin,
              vehicleName: name,
              reason: "arrival",
              nowMs,
              distanceM: Math.round(dist),
              speedKmh: v.speedKmh,
            });
          }
          await this.persistState();
        }
        return;
      }

      if (
        v.state === "ARRIVING" && dist <= this.arriveRadiusM && v.gear === "P"
      ) {
        v.state = "HOME_PARKED";
        v.leavingParkedSinceMs = null;
        await this.persistState();
        return;
      }

      const depDist = this.departureZoneDistanceM(v, zones);
      const resetAborted = this.maybeResetAbortedDeparture(v, nowMs, depDist);
      if (resetAborted || this.shouldPersistSteadyLocation(v, nowMs)) {
        await this.persistState();
      }
      return;
    }

    if (signal.type === "gear") {
      // Tesla Hermes sends Value_Invalid (raw === null) when parked with the Drive Rail
      // powered down. Physically a Tesla cannot power down its Drive Rail outside Park,
      // so while HOME_PARKED this confirms Park ("P") even if the driver later presses
      // brake + shifts into D/R within < 1s. Other invalid strings (ShiftStateInvalid/SNA)
      // are transient CAN states and are ignored without overwriting `v.gear`.
      if (signal.gear === null) {
        if (
          signal.raw === null && v.state === "HOME_PARKED" && v.gear === null
        ) {
          v.gear = "P";
          v.speedKmh = 0;
          v.speedUpdatedAtMs = nowMs;
          await this.persistState();
        }
        return;
      }

      const prevGear = v.gear;
      const prevState = v.state;
      const prevLeavingParkedSinceMs = v.leavingParkedSinceMs;
      const newGear = signal.gear;

      // Reset an aborted departure if the car stayed parked beyond the window and
      // slept before any further location/speed packet arrived.
      if (
        newGear !== "P" &&
        v.state === "LEAVING" &&
        v.gear === "P" &&
        v.leavingParkedSinceMs !== null
      ) {
        const zones = await this.resolveGeoZones();
        const depDist = this.departureZoneDistanceM(v, zones);
        this.maybeResetAbortedDeparture(v, nowMs, depDist);
      }

      v.gear = newGear;

      if (newGear === "P") {
        v.speedKmh = 0;
        v.speedUpdatedAtMs = nowMs;
        v.lastApproachDeltaM = null;
        const zones = await this.resolveGeoZones();
        const depDist = this.departureZoneDistanceM(v, zones);

        if (
          v.state === "ARRIVING" &&
          ((v.distanceM !== null && v.distanceM <= this.arriveRadiusM) ||
            (depDist !== null && depDist <= this.homeRadiusM))
        ) {
          const name = await this.resolveVehicleName(signal.vin);
          this.logger.info(`${name}: ARRIVING -> HOME_PARKED (Gear=P)`);
          v.state = "HOME_PARKED";
          v.leavingParkedSinceMs = null;
        } else if (
          v.state === "LEAVING" &&
          depDist !== null &&
          depDist <= this.homeRadiusM
        ) {
          v.leavingParkedSinceMs ??= nowMs;
          this.maybeResetAbortedDeparture(v, nowMs, depDist);
        }
        if (
          prevGear !== newGear ||
          v.state !== prevState ||
          v.leavingParkedSinceMs !== prevLeavingParkedSinceMs
        ) {
          await this.persistState();
        }
        return;
      }

      if (newGear === "R") {
        v.leavingParkedSinceMs = null;
        if (
          prevGear !== newGear ||
          v.state !== prevState ||
          v.leavingParkedSinceMs !== prevLeavingParkedSinceMs
        ) {
          await this.persistState();
        }
        return;
      }

      if (newGear === "D") {
        v.leavingParkedSinceMs = null;
        const zones = await this.resolveGeoZones();

        // Refresh distance if home coordinates exist and distance wasn't computed yet
        if (
          v.distanceM === null &&
          v.latitude !== null &&
          v.longitude !== null &&
          zones
        ) {
          v.distanceM = Math.round(
            haversineMetres(
              zones.gate.lat,
              zones.gate.lng,
              v.latitude,
              v.longitude,
            ) * 10,
          ) / 10;
          v.locationInitialized = true;
        }

        const depDist = this.departureZoneDistanceM(v, zones);

        // Departure trigger: HOME_PARKED -> LEAVING on transition into D (e.g. P -> D or P -> R -> D) within homeRadiusM (default 35m)
        if (
          v.state === "HOME_PARKED" &&
          v.locationInitialized &&
          depDist !== null &&
          depDist <= this.homeRadiusM &&
          (prevGear === "P" || prevGear === "R" || prevGear === "N")
        ) {
          const name = await this.resolveVehicleName(signal.vin);
          this.logger.info(
            `${name}: HOME_PARKED -> LEAVING (${prevGear} -> D at ${
              Math.round(depDist)
            } m from parking/gate)`,
          );
          v.state = "LEAVING";
          if (this.enabled) {
            await this.attemptTrigger({
              vehicleId: signal.vin,
              vehicleName: name,
              reason: "departure",
              nowMs,
              distanceM: Math.round(depDist),
              speedKmh: v.speedKmh,
            });
          }
          await this.persistState();
          return;
        }

        // Arrival completion if vehicle entered <= arriveRadiusM right before Gear=D/R packet
        if (
          v.state === "AWAY" &&
          v.locationInitialized &&
          v.distanceM !== null &&
          v.distanceM <= this.arriveRadiusM
        ) {
          const name = await this.resolveVehicleName(signal.vin);
          this.logger.info(
            `${name}: AWAY -> ARRIVING (Gear=${newGear} at ${
              Math.round(v.distanceM)
            } m)`,
          );
          v.state = "ARRIVING";
          if (this.enabled) {
            await this.attemptTrigger({
              vehicleId: signal.vin,
              vehicleName: name,
              reason: "arrival",
              nowMs,
              distanceM: Math.round(v.distanceM),
              speedKmh: v.speedKmh,
            });
          }
          await this.persistState();
          return;
        }
      }

      if (
        prevGear !== newGear ||
        v.state !== prevState ||
        v.leavingParkedSinceMs !== prevLeavingParkedSinceMs
      ) {
        await this.persistState();
      }
      return;
    }

    if (signal.type === "speed") {
      if (v.gear === "P" && signal.speedKmh === 0) {
        v.speedKmh = 0;
        v.speedUpdatedAtMs = nowMs;
        const zones = await this.resolveGeoZones();
        const depDist = this.departureZoneDistanceM(v, zones);
        if (this.maybeResetAbortedDeparture(v, nowMs, depDist)) {
          await this.persistState();
        }
        return;
      }

      v.speedKmh = signal.speedKmh;
      v.speedUpdatedAtMs = nowMs;
      if (signal.speedKmh < this.arriveMinSpeedKmh) {
        v.lastApproachDeltaM = null;
      }

      // Speed-only triggers stay strictly within the base arriveRadiusM; the extended
      // speed-adaptive anticipation band (> arriveRadiusM) always waits for a fresh
      // 1 s Location fix so a U-turn / pull-away never fires on a stale approach delta.
      const speedApproachOk = v.distanceM !== null &&
        v.distanceM <= this.arriveRadiusM &&
        (v.lastApproachDeltaM === null ||
          v.lastApproachDeltaM >= -APPROACH_MIN_DECREASE_M);
      if (
        v.state === "AWAY" &&
        v.locationInitialized &&
        v.distanceM !== null &&
        this.isVehicleMoving(v, nowMs) &&
        speedApproachOk
      ) {
        const name = await this.resolveVehicleName(signal.vin);
        const etaLabel = this.formatArrivalEta(v.distanceM, signal.speedKmh);
        this.logger.info(
          `${name}: AWAY -> ARRIVING (speed=${signal.speedKmh} km/h at ${
            Math.round(v.distanceM)
          } m <= ${this.arriveRadiusM} m${etaLabel})`,
        );
        v.state = "ARRIVING";
        if (this.enabled) {
          await this.attemptTrigger({
            vehicleId: signal.vin,
            vehicleName: name,
            reason: "arrival",
            nowMs,
            distanceM: Math.round(v.distanceM),
            speedKmh: signal.speedKmh,
          });
        }
        await this.persistState();
      }
    }
  }

  /**
   * Compute speed-adaptive arrival radius targeting ~12s anticipation
   * (clamped between base arriveRadiusM and arriveMaxRadiusM).
   */
  private getEffectiveArriveRadiusM(
    v: VehicleGateRuntime,
    nowMs: number,
  ): number {
    if (
      v.speedKmh !== null &&
      v.speedUpdatedAtMs !== null &&
      nowMs - v.speedUpdatedAtMs <= SPEED_ANTICIPATION_FRESH_MS &&
      v.speedKmh > this.arriveMinSpeedKmh
    ) {
      const speedMs = v.speedKmh / 3.6;
      const dynamicM = Math.round(speedMs * this.arriveAnticipationSeconds);
      return Math.max(
        this.arriveRadiusM,
        Math.min(this.arriveMaxRadiusM, dynamicM),
      );
    }
    return this.arriveRadiusM;
  }

  /**
   * Confirm the vehicle is actually approaching the gate:
   * - In the extended speed-anticipation zone (`arriveRadiusM < dist <= effectiveArriveM`),
   *   require strict distance decrease (`prevDist - dist >= 2m`) to avoid premature triggers.
   * - Inside the base radius (`dist <= arriveRadiusM`), allow approaching, small GPS jitter
   *   (<= 2m), or first fix after cellular reconnect from far away (`>= awayRadiusM`).
   */
  private isApproachingGate(
    prevDistM: number | null,
    distM: number,
    effectiveArriveM: number,
  ): boolean {
    if (distM > this.arriveRadiusM && distM <= effectiveArriveM) {
      return prevDistM !== null &&
        (prevDistM - distM) >= APPROACH_MIN_DECREASE_M;
    }
    if (prevDistM === null || prevDistM >= this.awayRadiusM) {
      return true;
    }
    return distM <= prevDistM + APPROACH_MIN_DECREASE_M;
  }

  private formatArrivalEta(distM: number, speedKmh: number | null): string {
    if (speedKmh === null || speedKmh <= this.arriveMinSpeedKmh) return "";
    const etaSec = distM / (speedKmh / 3.6);
    if (!Number.isFinite(etaSec) || etaSec <= 0 || etaSec > 120) return "";
    return ` [ETA ${etaSec.toFixed(1)}s]`;
  }

  private isVehicleMoving(v: VehicleGateRuntime, nowMs: number): boolean {
    if (v.gear === "D") return true;
    if (v.gear === "P" || v.gear === "R") return false;
    if (
      v.speedKmh !== null &&
      v.speedUpdatedAtMs !== null &&
      nowMs - v.speedUpdatedAtMs <= 30_000 &&
      v.speedKmh > this.arriveMinSpeedKmh
    ) {
      return true;
    }
    return false;
  }

  private maybeResetAbortedDeparture(
    v: VehicleGateRuntime,
    nowMs: number,
    depDistM: number | null,
  ): boolean {
    if (
      v.state === "LEAVING" &&
      v.gear === "P" &&
      depDistM !== null &&
      depDistM <= this.homeRadiusM &&
      v.leavingParkedSinceMs !== null &&
      nowMs - v.leavingParkedSinceMs >=
        Math.max(this.cooldownMs, ABORTED_DEPARTURE_PARK_MS)
    ) {
      v.state = "HOME_PARKED";
      v.leavingParkedSinceMs = null;
      return true;
    }
    return false;
  }

  getCooldownRemainingMs(nowMs = this.now()): number {
    if (this.lastTriggeredAtMs === null) return 0;
    const elapsed = nowMs - this.lastTriggeredAtMs;
    if (elapsed < 0) return this.cooldownMs;
    return Math.max(0, this.cooldownMs - elapsed);
  }

  private recordTriggerEvent(event: GateTriggerEvent): void {
    this.lastTrigger = event;
    this.recentTriggers = [event, ...this.recentTriggers].slice(
      0,
      MAX_RECENT_TRIGGERS,
    );
  }

  private async attemptTrigger(params: {
    vehicleId: string | null;
    vehicleName: string;
    reason: GateTriggerReason;
    nowMs: number;
    distanceM?: number | null;
    speedKmh?: number | null;
  }): Promise<GateOpenAttemptResult> {
    const remainingMs = this.getCooldownRemainingMs(params.nowMs);
    if (remainingMs > 0) {
      const remainingSec = Math.ceil(remainingMs / 1000);
      this.logger.warn(
        `Ouverture portail ignorée pour ${params.vehicleName} (${
          formatTriggerReasonFr(params.reason)
        }) : cooldown global actif (${remainingSec}s restantes)`,
      );
      return {
        triggered: false,
        dryRun: this.dryRun,
        cooldownRemainingSeconds: remainingSec,
        ignoredReason: "cooldown",
        lastTrigger: this.lastTrigger,
      };
    }

    // Stamp cooldown synchronously BEFORE awaiting network I/O so two near-simultaneous
    // impulses (two cars together or double tap) can NEVER race and stop the gate mid-travel.
    const previousTriggeredAtMs = this.lastTriggeredAtMs;
    this.lastTriggeredAtMs = params.nowMs;

    const event: GateTriggerEvent = {
      timestamp: new Date(params.nowMs).toISOString(),
      vehicleId: params.vehicleId,
      vehicleName: params.vehicleName,
      reason: params.reason,
      dryRun: this.dryRun,
      ...(params.distanceM !== undefined
        ? { distanceM: params.distanceM }
        : {}),
      ...(params.speedKmh !== undefined ? { speedKmh: params.speedKmh } : {}),
    };
    const reasonFr = formatTriggerReasonFr(params.reason);

    if (this.dryRun) {
      this.recordTriggerEvent(event);
      this.logger.info(
        `[DRY-RUN] Ouverture portail déclenchée par ${params.vehicleName} (${reasonFr})`,
      );
      await this.persistState();
      return {
        triggered: true,
        dryRun: true,
        cooldownRemainingSeconds: Math.ceil(this.cooldownMs / 1000),
        lastTrigger: this.lastTrigger,
      };
    }

    try {
      const res = await this.doorBirdClient.openDoor();
      this.recordTriggerEvent({ ...event, durationMs: res.durationMs });
      this.logger.info(
        `Ouverture portail déclenchée par ${params.vehicleName} (${reasonFr}) — DoorBird RETURNCODE=1 en ${res.durationMs}ms`,
      );
      await this.persistState();
      return {
        triggered: true,
        dryRun: false,
        cooldownRemainingSeconds: Math.ceil(this.cooldownMs / 1000),
        lastTrigger: this.lastTrigger,
      };
    } catch (err) {
      // Only release the cooldown if we know for certain the request failed before
      // any packet could actuate the relay (missing config, invalid target, or 401/403 auth).
      if (
        err instanceof DoorBirdError &&
        (err.code === "NOT_CONFIGURED" ||
          err.code === "NON_LAN_TARGET" ||
          err.code === "INVALID_RELAY" ||
          err.code === "AUTH_FAILED")
      ) {
        this.lastTriggeredAtMs = previousTriggeredAtMs;
      } else {
        await this.persistState();
      }
      this.logger.error(
        `Échec ouverture portail DoorBird pour ${params.vehicleName} (${reasonFr}):`,
        err,
      );
      throw err;
    }
  }

  async setEnabled(enabled: boolean): Promise<GateStatusView> {
    if (!this.initialized) {
      await this.initFromDatabase();
    }
    this.enabled = enabled;
    this.logger.info(
      `Automatisation portail ${enabled ? "ACTIVÉE" : "DÉSACTIVÉE"}`,
    );
    await this.persistState();
    return await this.getStatus();
  }

  async openManual(): Promise<GateOpenAttemptResult> {
    if (!this.initialized) {
      await this.initFromDatabase();
    }
    return await this.attemptTrigger({
      vehicleId: null,
      vehicleName: "Manuel",
      reason: "manual",
      nowMs: this.now(),
    });
  }

  async getStatus(): Promise<GateStatusView> {
    if (!this.initialized) {
      await this.initFromDatabase();
    }
    const nowMs = this.now();
    const rows = await this.db.getVehicles();
    const teslaRows = rows.filter((r) => r.adapterType === "tesla");

    const vehicles: GateVehicleStatusView[] = teslaRows.map((row) => {
      const runtime = this.ensureVehicleRuntime(row.id);
      const syncStatus = this.telemetrySyncByVin.get(row.id);
      const atHome = runtime.state === "HOME_PARKED" ||
        runtime.state === "ARRIVING" ||
        (runtime.state === "LEAVING" &&
          runtime.distanceM !== null &&
          runtime.distanceM <= this.arriveRadiusM);
      return {
        vehicleId: row.id,
        name: row.name,
        state: runtime.state,
        atHome,
        gear: runtime.gear,
        distanceM: runtime.distanceM !== null
          ? Math.round(runtime.distanceM)
          : null,
        connected: runtime.connected,
        keyPaired: syncStatus ? syncStatus.keyPaired : null,
        telemetryConfigured: syncStatus ? syncStatus.configured : null,
        lastSignalAt: runtime.lastSignalAt,
      };
    });

    return {
      enabled: this.enabled,
      dryRun: this.dryRun,
      doorbirdConfigured: this.doorBirdClient.isConfigured(),
      cooldownSeconds: Math.round(this.cooldownMs / 1000),
      cooldownRemainingSeconds: Math.ceil(
        this.getCooldownRemainingMs(nowMs) / 1000,
      ),
      lastTrigger: this.lastTrigger,
      recentTriggers: [...this.recentTriggers],
      vehicles,
    };
  }

  /**
   * Synchronize `fleet_telemetry_config` with all configured Tesla vehicles
   * when `GATE_TELEMETRY_PUBLIC_HOST` + CA certificate are provided.
   * Pure cloud operation — never wakes sleeping vehicles.
   */
  async syncFleetTelemetry(): Promise<VehicleTelemetrySyncStatus[]> {
    const hostname = (
      this.options.telemetryPublicHost ??
        Deno.env.get("GATE_TELEMETRY_PUBLIC_HOST") ??
        ""
    ).trim();
    if (!hostname) return [];

    const port = this.options.telemetryPublicPort ??
      parsePositiveNumber(Deno.env.get("GATE_TELEMETRY_PUBLIC_PORT"), 8443);

    let ca = (
      this.options.telemetryCaPem ?? Deno.env.get("GATE_TELEMETRY_CA_PEM") ?? ""
    ).replace(/\\n/g, "\n").trim();

    if (!ca) {
      const caFile = (Deno.env.get("GATE_TELEMETRY_CA_FILE") ?? "").trim();
      if (caFile) {
        try {
          ca = (await Deno.readTextFile(caFile)).trim();
        } catch (err) {
          this.logger.warn(
            `Could not read GATE_TELEMETRY_CA_FILE at "${caFile}":`,
            err,
          );
          return [];
        }
      }
    }

    if (!ca) return [];

    // Default expiry: 240 days (within server leaf cert validity)
    const exp = Math.floor(this.now() / 1000) + 240 * 86400;
    const spec: VehicleTelemetryStreamSpec = {
      hostname,
      port,
      ca,
      exp,
      fields: {
        // Gate automation (real-time departure & 1s arrival tracking)
        Gear: { interval_seconds: 1 },
        Location: { interval_seconds: 1 },
        VehicleSpeed: { interval_seconds: 1, minimum_delta: 0.5 },
        // Solar charging telemetry (real-time zero-poll regulation)
        DetailedChargeState: { interval_seconds: 2 },
        BatteryLevel: { interval_seconds: 30, minimum_delta: 1 },
        ChargeLimitSoc: { interval_seconds: 5, minimum_delta: 1 },
        ChargeAmps: { interval_seconds: 2, minimum_delta: 1 },
        ChargeCurrentRequest: { interval_seconds: 2, minimum_delta: 1 },
        ChargeCurrentRequestMax: { interval_seconds: 30, minimum_delta: 1 },
        ACChargingPower: { interval_seconds: 5, minimum_delta: 0.1 },
        ChargerVoltage: { interval_seconds: 15, minimum_delta: 2 },
        ChargerPhases: { interval_seconds: 30 },
        ChargePortDoorOpen: { interval_seconds: 5 },
        TimeToFullCharge: { interval_seconds: 60, minimum_delta: 0.05 },
        ACChargingEnergyIn: { interval_seconds: 60, minimum_delta: 0.1 },
      },
    };

    const allResults: VehicleTelemetrySyncStatus[] = [];
    for (const plugin of this.vehicleRegistry.getAll()) {
      if (!plugin.syncFleetTelemetry) continue;
      const statuses = await plugin.syncFleetTelemetry(spec);
      for (const st of statuses) {
        this.telemetrySyncByVin.set(st.vehicleId, st);
        allResults.push(st);
      }
    }
    return allResults;
  }

  private shouldPersistSteadyLocation(
    v: VehicleGateRuntime,
    nowMs: number,
  ): boolean {
    if (v.latitude === null || v.longitude === null) return false;
    if (
      v.lastPersistedLat === undefined ||
      v.lastPersistedLat === null ||
      v.lastPersistedLon === undefined ||
      v.lastPersistedLon === null
    ) {
      return true;
    }
    const lastAt = v.lastPersistedCoordsAtMs ?? 0;
    if (
      nowMs >= lastAt && nowMs - lastAt < STEADY_LOCATION_PERSIST_INTERVAL_MS
    ) {
      return false;
    }
    const movedM = haversineMetres(
      v.lastPersistedLat,
      v.lastPersistedLon,
      v.latitude,
      v.longitude,
    );
    return movedM >= STEADY_LOCATION_PERSIST_MIN_MOVE_M;
  }

  private persistState(): Promise<void> {
    const persistedAtMs = this.now();
    const vehiclesRecord: PersistedGateStateV1["vehicles"] = {};
    for (const [vin, v] of this.vehicles.entries()) {
      v.lastPersistedLat = v.latitude;
      v.lastPersistedLon = v.longitude;
      v.lastPersistedCoordsAtMs = persistedAtMs;
      vehiclesRecord[vin] = {
        state: v.state,
        gear: v.gear,
        latitude: v.latitude,
        longitude: v.longitude,
        distanceM: v.distanceM,
        locationInitialized: v.locationInitialized,
        leavingParkedSinceMs: v.leavingParkedSinceMs,
        lastSignalAt: v.lastSignalAt,
      };
    }
    const snapshot: PersistedGateStateV1 = {
      version: 1,
      enabled: this.enabled,
      lastTriggeredAtMs: this.lastTriggeredAtMs,
      lastTrigger: this.lastTrigger,
      recentTriggers: this.recentTriggers,
      vehicles: vehiclesRecord,
    };
    const serialized = JSON.stringify(snapshot);
    this.persistChain = this.persistChain
      .catch(() => {})
      .then(() => this.db.setPluginConfig(PERSISTED_STATE_KEY, serialized))
      .catch((err) => {
        this.logger.error("Failed to persist gate state to SQLite:", err);
      });
    return this.persistChain;
  }
}
