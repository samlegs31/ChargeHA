/// <reference lib="deno.ns" />
import type {
  DetailedChargeState,
  VehicleTelemetryUpdate,
} from "@chargeha/plugins/types";
import type { Logger } from "../../lib/Logger.ts";

export type NormalizedGear = "P" | "R" | "N" | "D";

export type ChargingTelemetryFieldName =
  | "DetailedChargeState"
  | "BatteryLevel"
  | "ChargeLimitSoc"
  | "ChargeAmps"
  | "ChargeCurrentRequest"
  | "ChargeCurrentRequestMax"
  | "ACChargingPower"
  | "ChargerVoltage"
  | "ChargerPhases"
  | "ChargePortDoorOpen"
  | "TimeToFullCharge"
  | "ACChargingEnergyIn";

export type TelemetrySignalEvent =
  | {
    type: "gear";
    vin: string;
    gear: NormalizedGear | null;
    raw: unknown;
    receivedAtMs: number;
  }
  | {
    type: "location";
    vin: string;
    latitude: number;
    longitude: number;
    receivedAtMs: number;
  }
  | {
    type: "speed";
    vin: string;
    speedKmh: number;
    speedMph: number;
    receivedAtMs: number;
  }
  | {
    type: "connectivity";
    vin: string;
    connected: boolean;
    receivedAtMs: number;
  }
  | {
    type: "charging";
    vin: string;
    field: ChargingTelemetryFieldName;
    update: Omit<VehicleTelemetryUpdate, "receivedAtMs">;
    receivedAtMs: number;
  };

const MILES_TO_KM = 1.609344;
const MAX_PACKET_PAYLOAD_BYTES = 65_536;
const MAX_CONCURRENT_CONNECTIONS = 8;
const CONNECT_HANDSHAKE_TIMEOUT_MS = 15_000;
const MIN_KEEPALIVE_TIMEOUT_MS = 30_000;
const DEFAULT_IDLE_TIMEOUT_MS = 180_000;

/**
 * Normalize Tesla Fleet Telemetry `Gear` / `ShiftState` values across firmware
 * versions (`"ShiftStateP"` | `"P"`, `"ShiftStateD"` | `"D"`, etc.).
 * Returns `null` for `ShiftStateInvalid`, `ShiftStateUnknown`, `ShiftStateSNA`, or `null`.
 */
export function normalizeTelemetryGear(value: unknown): NormalizedGear | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  switch (trimmed) {
    case "P":
    case "ShiftStateP":
      return "P";
    case "R":
    case "ShiftStateR":
      return "R";
    case "N":
    case "ShiftStateN":
      return "N";
    case "D":
    case "ShiftStateD":
      return "D";
    default:
      return null;
  }
}

/**
 * Parse a Tesla Fleet Telemetry `Location` JSON payload (`{ latitude, longitude }`).
 * Rejects invalid coordinates and `(0, 0)` null-island glitches.
 */
export function parseTelemetryLocation(
  value: unknown,
): { latitude: number; longitude: number } | null {
  if (!value || typeof value !== "object") return null;
  const rec = value as Record<string, unknown>;
  const rawLat = rec.latitude ?? rec.Latitude;
  const rawLon = rec.longitude ?? rec.Longitude;
  const lat = typeof rawLat === "number"
    ? rawLat
    : typeof rawLat === "string"
    ? Number(rawLat)
    : NaN;
  const lon = typeof rawLon === "number"
    ? rawLon
    : typeof rawLon === "string"
    ? Number(rawLon)
    : NaN;

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  if (Math.abs(lat) < 1e-6 && Math.abs(lon) < 1e-6) return null;
  return { latitude: lat, longitude: lon };
}

/**
 * Parse Tesla Fleet Telemetry `VehicleSpeed` (reported in mph) into `{ speedMph, speedKmh }`.
 */
export function parseTelemetrySpeed(
  value: unknown,
): { speedMph: number; speedKmh: number } | null {
  if (value === null || value === undefined || value === "") return null;
  const mph = typeof value === "number"
    ? value
    : typeof value === "string"
    ? Number(value.trim())
    : NaN;
  if (!Number.isFinite(mph) || mph < 0 || mph > 300) return null;
  return {
    speedMph: mph,
    speedKmh: Math.round(mph * MILES_TO_KM * 100) / 100,
  };
}

/**
 * Normalize Tesla Fleet Telemetry `DetailedChargeState` across protobuf enum
 * string formats (`"DetailedChargeStateCharging"` | `"Charging"` | `4`).
 * Returns `null` for Unknown/Invalid/empty values so transient glitches never
 * overwrite valid charging state.
 */
export function normalizeDetailedChargeState(
  value: unknown,
): DetailedChargeState | null {
  if (typeof value === "number") {
    switch (value) {
      case 1:
        return "Disconnected";
      case 2:
        return "NoPower";
      case 3:
        return "Starting";
      case 4:
        return "Charging";
      case 5:
        return "Complete";
      case 6:
        return "Stopped";
      default:
        return null;
    }
  }
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/^DetailedChargeState/, "");
  switch (normalized) {
    case "Disconnected":
    case "NoPower":
    case "Starting":
    case "Charging":
    case "Complete":
    case "Stopped":
      return normalized;
    default:
      return null;
  }
}

function parseBoundedTelemetryNumber(
  value: unknown,
  min: number,
  max: number,
): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number"
    ? value
    : typeof value === "string"
    ? Number(value.trim())
    : NaN;
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function parseTelemetryBoolean(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const trimmed = value.trim().toLowerCase();
    if (trimmed === "true") return true;
    if (trimmed === "false") return false;
  }
  return null;
}

/**
 * Parse an MQTT topic and JSON payload emitted by `tesla/fleet-telemetry`'s
 * `datastore/mqtt` producer:
 * - `<topicBase>/<VIN>/v/<FieldName>`
 * - `<topicBase>/<VIN>/connectivity`
 */
export function parseFleetTelemetryMqttMessage(
  topic: string,
  payloadText: string,
  expectedTopicBase: string,
  nowMs = Date.now(),
): TelemetrySignalEvent | null {
  const parts = topic.split("/").filter(Boolean);
  if (parts.length < 3) return null;

  const baseParts = expectedTopicBase.split("/").filter(Boolean);
  if (parts.length < baseParts.length + 2) return null;
  for (let i = 0; i < baseParts.length; i++) {
    if (parts[i] !== baseParts[i]) return null;
  }

  const vin = parts[baseParts.length];
  if (!/^[A-HJ-NPR-Z0-9]{17}$/i.test(vin)) return null;
  const normalizedVin = vin.toUpperCase();

  let parsed: unknown;
  try {
    parsed = JSON.parse(payloadText);
  } catch {
    return null;
  }

  const category = parts[baseParts.length + 1];
  if (category === "connectivity" && parts.length === baseParts.length + 2) {
    if (!parsed || typeof parsed !== "object") return null;
    const status = String(
      (parsed as Record<string, unknown>).Status ?? "",
    ).toUpperCase();
    if (status !== "CONNECTED" && status !== "DISCONNECTED") return null;
    return {
      type: "connectivity",
      vin: normalizedVin,
      connected: status === "CONNECTED",
      receivedAtMs: nowMs,
    };
  }

  if (category === "v" && parts.length === baseParts.length + 3) {
    const field = parts[baseParts.length + 2];
    switch (field) {
      case "Gear":
        return {
          type: "gear",
          vin: normalizedVin,
          gear: normalizeTelemetryGear(parsed),
          raw: parsed,
          receivedAtMs: nowMs,
        };
      case "Location": {
        const loc = parseTelemetryLocation(parsed);
        if (!loc) return null;
        return {
          type: "location",
          vin: normalizedVin,
          latitude: loc.latitude,
          longitude: loc.longitude,
          receivedAtMs: nowMs,
        };
      }
      case "VehicleSpeed": {
        const speed = parseTelemetrySpeed(parsed);
        if (!speed) return null;
        return {
          type: "speed",
          vin: normalizedVin,
          speedKmh: speed.speedKmh,
          speedMph: speed.speedMph,
          receivedAtMs: nowMs,
        };
      }
      case "DetailedChargeState": {
        const state = normalizeDetailedChargeState(parsed);
        if (!state) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { detailedChargeState: state },
          receivedAtMs: nowMs,
        };
      }
      case "BatteryLevel": {
        const n = parseBoundedTelemetryNumber(parsed, 0, 100);
        if (n === null) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { batteryLevel: Math.round(n) },
          receivedAtMs: nowMs,
        };
      }
      case "ChargeLimitSoc": {
        const n = parseBoundedTelemetryNumber(parsed, 50, 100);
        if (n === null) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { chargeLimit: Math.round(n) },
          receivedAtMs: nowMs,
        };
      }
      case "ChargeAmps": {
        const n = parseBoundedTelemetryNumber(parsed, 0, 100);
        if (n === null) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { chargeAmpsActual: Math.round(n) },
          receivedAtMs: nowMs,
        };
      }
      case "ChargeCurrentRequest": {
        const n = parseBoundedTelemetryNumber(parsed, 0, 100);
        if (n === null) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { chargeAmpsRequested: Math.round(n) },
          receivedAtMs: nowMs,
        };
      }
      case "ChargeCurrentRequestMax": {
        const n = parseBoundedTelemetryNumber(parsed, 0, 100);
        if (n === null) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { chargeAmpsMax: Math.round(n) },
          receivedAtMs: nowMs,
        };
      }
      case "ACChargingPower": {
        const n = parseBoundedTelemetryNumber(parsed, 0, 50);
        if (n === null) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { acChargingPowerKw: Math.round(n * 100) / 100 },
          receivedAtMs: nowMs,
        };
      }
      case "ChargerVoltage": {
        const n = parseBoundedTelemetryNumber(parsed, 0, 600);
        if (n === null) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { chargerVoltage: Math.round(n) },
          receivedAtMs: nowMs,
        };
      }
      case "ChargerPhases": {
        const n = parseBoundedTelemetryNumber(parsed, 1, 3);
        if (n === null) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { chargerPhases: Math.round(n) },
          receivedAtMs: nowMs,
        };
      }
      case "ChargePortDoorOpen": {
        const open = parseTelemetryBoolean(parsed);
        if (open === null) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { chargePortOpen: open },
          receivedAtMs: nowMs,
        };
      }
      case "TimeToFullCharge": {
        // Tesla Fleet Telemetry reports TimeToFullCharge in hours.
        const hours = parseBoundedTelemetryNumber(parsed, 0, 240);
        if (hours === null) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { minutesToFull: Math.round(hours * 60) },
          receivedAtMs: nowMs,
        };
      }
      case "ACChargingEnergyIn": {
        const kwh = parseBoundedTelemetryNumber(parsed, 0, 500);
        if (kwh === null) return null;
        return {
          type: "charging",
          vin: normalizedVin,
          field,
          update: { energyAddedKwh: Math.round(kwh * 100) / 100 },
          receivedAtMs: nowMs,
        };
      }
      default:
        return null;
    }
  }

  return null;
}

function constantTimeEquals(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

function readMqttString(
  buf: Uint8Array,
  offset: number,
): { value: string; nextOffset: number } | null {
  if (offset + 2 > buf.length) return null;
  const len = (buf[offset] << 8) | buf[offset + 1];
  const end = offset + 2 + len;
  if (end > buf.length) return null;
  return {
    value: new TextDecoder().decode(buf.subarray(offset + 2, end)),
    nextOffset: end,
  };
}

function readMqttBytes(
  buf: Uint8Array,
  offset: number,
): { value: Uint8Array; nextOffset: number } | null {
  if (offset + 2 > buf.length) return null;
  const len = (buf[offset] << 8) | buf[offset + 1];
  const end = offset + 2 + len;
  if (end > buf.length) return null;
  return {
    value: buf.subarray(offset + 2, end),
    nextOffset: end,
  };
}

export interface TelemetryMqttReceiverOptions {
  hostname?: string;
  port: number;
  topicBase?: string;
  username?: string;
  password?: string;
  /** Optional override for per-connection read idle timeout (ms), useful for tests. */
  idleTimeoutMs?: number;
  logger: Logger;
  onSignal: (event: TelemetrySignalEvent) => void | Promise<void>;
}

/**
 * Ultra-lightweight embedded MQTT v3.1.1 TCP ingress receiver for
 * `tesla/fleet-telemetry`'s `datastore/mqtt` publisher.
 * Eliminates the need for an external broker (Mosquitto/Kafka/Redis) on the Pi 3B+.
 */
export class TelemetryMqttReceiver {
  private listener: Deno.TcpListener | null = null;
  private readonly activeConns = new Set<Deno.Conn>();
  private acceptLoopPromise: Promise<void> | null = null;
  private signalQueue: Promise<void> = Promise.resolve();
  private stopping = false;
  private readonly topicBase: string;

  constructor(private readonly opts: TelemetryMqttReceiverOptions) {
    this.topicBase = (opts.topicBase ?? "evsolar").replace(/^\/+|\/+$/g, "") ||
      "evsolar";
  }

  get port(): number | null {
    if (!this.listener) return null;
    return (this.listener.addr as Deno.NetAddr).port;
  }

  start(): number {
    if (this.listener) {
      return (this.listener.addr as Deno.NetAddr).port;
    }
    this.stopping = false;
    this.listener = Deno.listen({
      hostname: this.opts.hostname ?? "0.0.0.0",
      port: this.opts.port,
    });
    const boundPort = (this.listener.addr as Deno.NetAddr).port;
    this.opts.logger.info(
      `Fleet Telemetry MQTT receiver listening on ${
        this.opts.hostname ?? "0.0.0.0"
      }:${boundPort} (topicBase="${this.topicBase}")`,
    );
    this.acceptLoopPromise = this.acceptLoop(this.listener);
    return boundPort;
  }

  async stop(): Promise<void> {
    this.stopping = true;
    if (this.listener) {
      try {
        this.listener.close();
      } catch {
        // Already closed
      }
      this.listener = null;
    }
    for (const conn of [...this.activeConns]) {
      try {
        conn.close();
      } catch {
        // Ignore close errors
      }
    }
    this.activeConns.clear();
    if (this.acceptLoopPromise) {
      await this.acceptLoopPromise.catch(() => {});
      this.acceptLoopPromise = null;
    }
    await this.signalQueue;
  }

  private async acceptLoop(listener: Deno.TcpListener): Promise<void> {
    while (!this.stopping) {
      let conn: Deno.Conn;
      try {
        conn = await listener.accept();
      } catch {
        break;
      }

      if (this.activeConns.size >= MAX_CONCURRENT_CONNECTIONS) {
        try {
          conn.close();
        } catch {
          // Ignore
        }
        continue;
      }

      this.activeConns.add(conn);
      this.handleConnection(conn).finally(() => {
        this.activeConns.delete(conn);
        try {
          conn.close();
        } catch {
          // Ignore
        }
      });
    }
  }

  private async writeAll(conn: Deno.Conn, packet: Uint8Array): Promise<void> {
    let written = 0;
    while (written < packet.length) {
      written += await conn.write(packet.subarray(written));
    }
  }

  private async handleConnection(conn: Deno.Conn): Promise<void> {
    let buffer: Uint8Array = new Uint8Array(0);
    const readChunk = new Uint8Array(4096);
    let authenticated = false;
    let connIdleTimeoutMs = this.opts.idleTimeoutMs ??
      CONNECT_HANDSHAKE_TIMEOUT_MS;

    while (!this.stopping) {
      let n: number | null;
      let idleTimer: ReturnType<typeof setTimeout> | null = null;
      try {
        idleTimer = setTimeout(() => {
          try {
            conn.close();
          } catch {
            // Ignore close errors on idle timeout
          }
        }, connIdleTimeoutMs);
        n = await conn.read(readChunk);
      } catch {
        return;
      } finally {
        if (idleTimer !== null) clearTimeout(idleTimer);
      }
      if (n === null || n === 0) return;

      const merged = new Uint8Array(buffer.length + n);
      merged.set(buffer, 0);
      merged.set(readChunk.subarray(0, n), buffer.length);
      buffer = merged;

      if (buffer.length > MAX_PACKET_PAYLOAD_BYTES * 2) {
        this.opts.logger.warn(
          "Telemetry MQTT connection exceeded max buffer size — closing",
        );
        return;
      }

      // Process all complete MQTT packets currently in buffer
      while (buffer.length >= 2) {
        const headerByte = buffer[0];
        const packetType = headerByte >>> 4;
        const flags = headerByte & 0x0f;

        // Decode variable-length Remaining Length (1..4 bytes)
        let multiplier = 1;
        let remainingLength = 0;
        let idx = 1;
        let lengthComplete = false;

        while (idx < buffer.length && idx <= 4) {
          const encodedByte = buffer[idx];
          remainingLength += (encodedByte & 0x7f) * multiplier;
          idx++;
          if ((encodedByte & 0x80) === 0) {
            lengthComplete = true;
            break;
          }
          multiplier *= 128;
        }

        if (!lengthComplete) {
          if (idx > 4) {
            // Malformed variable-length integer
            return;
          }
          // Wait for more bytes
          break;
        }

        if (remainingLength > MAX_PACKET_PAYLOAD_BYTES) {
          this.opts.logger.warn(
            `Telemetry MQTT packet too large (${remainingLength} bytes) — closing`,
          );
          return;
        }

        const packetEnd = idx + remainingLength;
        if (buffer.length < packetEnd) {
          // Wait for full payload
          break;
        }

        const body = buffer.subarray(idx, packetEnd);
        buffer = buffer.slice(packetEnd);

        const keepOpen = await this.processPacket(
          conn,
          packetType,
          flags,
          body,
          () => authenticated,
          (v) => {
            authenticated = v;
          },
          (keepAliveSec) => {
            connIdleTimeoutMs = this.opts.idleTimeoutMs ??
              (keepAliveSec > 0
                ? Math.max(
                  MIN_KEEPALIVE_TIMEOUT_MS,
                  Math.round(keepAliveSec * 1500),
                )
                : DEFAULT_IDLE_TIMEOUT_MS);
          },
        );
        if (!keepOpen) return;
      }
    }
  }

  private async processPacket(
    conn: Deno.Conn,
    packetType: number,
    flags: number,
    body: Uint8Array,
    isAuthenticated: () => boolean,
    setAuthenticated: (val: boolean) => void,
    onKeepAlive: (keepAliveSec: number) => void,
  ): Promise<boolean> {
    // 1 = CONNECT
    if (packetType === 1) {
      const proto = readMqttString(body, 0);
      if (!proto || (proto.value !== "MQTT" && proto.value !== "MQIsdp")) {
        await this.writeAll(conn, new Uint8Array([0x20, 0x02, 0x00, 0x01]));
        return false;
      }
      let offset = proto.nextOffset;
      if (offset + 4 > body.length) return false;
      const connectFlags = body[offset + 1];
      const keepAliveSec = (body[offset + 2] << 8) | body[offset + 3];
      offset += 4; // protocol level (1) + connect flags (1) + keepalive (2)

      const clientId = readMqttString(body, offset);
      if (!clientId) return false;
      offset = clientId.nextOffset;

      // Skip Will Topic & Will Message if Will Flag (bit 2) is set
      if ((connectFlags & 0x04) !== 0) {
        const willTopic = readMqttString(body, offset);
        if (!willTopic) return false;
        const willMsg = readMqttBytes(body, willTopic.nextOffset);
        if (!willMsg) return false;
        offset = willMsg.nextOffset;
      }

      let username = "";
      let password = "";
      if ((connectFlags & 0x80) !== 0) {
        const u = readMqttString(body, offset);
        if (!u) return false;
        username = u.value;
        offset = u.nextOffset;
      }
      if ((connectFlags & 0x40) !== 0) {
        const p = readMqttBytes(body, offset);
        if (!p) return false;
        password = new TextDecoder().decode(p.value);
      }

      const expectedUser = this.opts.username ?? "";
      const expectedPass = this.opts.password ?? "";
      if (expectedUser || expectedPass) {
        const userOk = constantTimeEquals(username, expectedUser);
        const passOk = constantTimeEquals(password, expectedPass);
        if (!userOk || !passOk) {
          this.opts.logger.warn(
            "Rejected unauthenticated MQTT telemetry client",
          );
          // CONNACK 0x05 = Connection Refused, not authorized
          await this.writeAll(conn, new Uint8Array([0x20, 0x02, 0x00, 0x05]));
          return false;
        }
      }

      setAuthenticated(true);
      onKeepAlive(keepAliveSec);
      // CONNACK 0x00 = Connection Accepted
      await this.writeAll(conn, new Uint8Array([0x20, 0x02, 0x00, 0x00]));
      return true;
    }

    if (!isAuthenticated()) {
      return false;
    }

    // 3 = PUBLISH
    if (packetType === 3) {
      const qos = (flags >>> 1) & 0x03;
      const topicField = readMqttString(body, 0);
      if (!topicField) return false;
      let offset = topicField.nextOffset;

      let packetIdHi = 0;
      let packetIdLo = 0;
      if (qos === 1 || qos === 2) {
        if (offset + 2 > body.length) return false;
        packetIdHi = body[offset];
        packetIdLo = body[offset + 1];
        offset += 2;
      }

      const payloadText = new TextDecoder().decode(body.subarray(offset));
      if (qos === 1) {
        // PUBACK
        await this.writeAll(
          conn,
          new Uint8Array([0x40, 0x02, packetIdHi, packetIdLo]),
        );
      } else if (qos === 2) {
        // PUBREC
        await this.writeAll(
          conn,
          new Uint8Array([0x50, 0x02, packetIdHi, packetIdLo]),
        );
      }

      const signal = parseFleetTelemetryMqttMessage(
        topicField.value,
        payloadText,
        this.topicBase,
      );
      if (signal) {
        this.signalQueue = this.signalQueue
          .then(async () => {
            await this.opts.onSignal(signal);
          })
          .catch((err) => {
            this.opts.logger.error("Error handling telemetry signal:", err);
          });
      }
      return true;
    }

    // 6 = PUBREL (for QoS 2 completeness) -> reply PUBCOMP
    if (packetType === 6) {
      if (body.length >= 2) {
        await this.writeAll(
          conn,
          new Uint8Array([0x70, 0x02, body[0], body[1]]),
        );
      }
      return true;
    }

    // 8 = SUBSCRIBE -> reply SUBACK with QoS 0
    if (packetType === 8) {
      if (body.length < 2) return false;
      await this.writeAll(
        conn,
        new Uint8Array([0x90, 0x03, body[0], body[1], 0x00]),
      );
      return true;
    }

    // 12 = PINGREQ -> reply PINGRESP
    if (packetType === 12) {
      await this.writeAll(conn, new Uint8Array([0xd0, 0x00]));
      return true;
    }

    // 14 = DISCONNECT
    if (packetType === 14) {
      return false;
    }

    return true;
  }
}
