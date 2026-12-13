/// <reference lib="deno.ns" />

export type DoorBirdErrorCode =
  | "NOT_CONFIGURED"
  | "NON_LAN_TARGET"
  | "INVALID_RELAY"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "AUTH_FAILED"
  | "HTTP_ERROR"
  | "INVALID_RESPONSE"
  | "RELAY_REJECTED";

export class DoorBirdError extends Error {
  readonly code: DoorBirdErrorCode;
  readonly httpStatus?: number;

  constructor(code: DoorBirdErrorCode, message: string, httpStatus?: number) {
    super(message);
    this.name = "DoorBirdError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface DoorBirdClientConfig {
  /** LAN IPv4 address (optionally `ip:port` for local test servers), e.g. `192.168.1.215`. */
  host: string;
  user: string;
  password: string;
  /** DoorBird relay number (`"1"` by default). */
  relay?: string;
  /** Strict HTTP timeout in milliseconds (`3000` by default). */
  timeoutMs?: number;
}

export interface DoorBirdOpenResult {
  ok: true;
  returnCode: "1";
  durationMs: number;
}

const DEFAULT_RELAY = "1";
const DEFAULT_TIMEOUT_MS = 3000;

/**
 * Verify that a target host (without port) is strictly a private LAN IPv4
 * address (RFC 1918 / link-local) or loopback for local unit tests.
 * Public Internet IPs and external domain names are unconditionally rejected.
 */
export function isAllowedDoorBirdHost(hostWithOptionalPort: string): boolean {
  const trimmed = hostWithOptionalPort.trim();
  if (!trimmed || trimmed.includes("/") || trimmed.includes("@")) return false;

  let hostname = trimmed;
  if (trimmed.includes(":")) {
    const parts = trimmed.split(":");
    if (parts.length !== 2) return false;
    const port = Number(parts[1]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
    hostname = parts[0];
  }

  if (hostname === "localhost") return true;

  const ipv4Match = hostname.match(
    /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/,
  );
  if (!ipv4Match) return false;

  const octets = ipv4Match.slice(1).map(Number);
  if (octets.some((o) => o < 0 || o > 255)) return false;

  const [a, b] = octets;
  if (a === 127) return true; // Loopback (tests)
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local
  return false;
}

function encodeBasicAuth(user: string, password: string): string {
  const bytes = new TextEncoder().encode(`${user}:${password}`);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `Basic ${btoa(binary)}`;
}

// ── Minimal pure-TS MD5 for RFC 2617 HTTP Digest fallback on DoorBird lighttpd ─

const MD5_S = [
  7,
  12,
  17,
  22,
  7,
  12,
  17,
  22,
  7,
  12,
  17,
  22,
  7,
  12,
  17,
  22,
  5,
  9,
  14,
  20,
  5,
  9,
  14,
  20,
  5,
  9,
  14,
  20,
  5,
  9,
  14,
  20,
  4,
  11,
  16,
  23,
  4,
  11,
  16,
  23,
  4,
  11,
  16,
  23,
  4,
  11,
  16,
  23,
  6,
  10,
  15,
  21,
  6,
  10,
  15,
  21,
  6,
  10,
  15,
  21,
  6,
  10,
  15,
  21,
];

const MD5_K = Array.from(
  { length: 64 },
  (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0,
);

function md5Hex(input: string): string {
  const msg = new TextEncoder().encode(input);
  const bitLenLo = (msg.length * 8) >>> 0;
  const bitLenHi = Math.floor((msg.length * 8) / 0x100000000) >>> 0;
  const totalLen = (((msg.length + 8) >>> 6) + 1) << 6;
  const buf = new Uint8Array(totalLen);
  buf.set(msg);
  buf[msg.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(totalLen - 8, bitLenLo, true);
  view.setUint32(totalLen - 4, bitLenHi, true);

  let a0 = 0x67452301 >>> 0;
  let b0 = 0xefcdab89 >>> 0;
  let c0 = 0x98badcfe >>> 0;
  let d0 = 0x10325476 >>> 0;

  for (let offset = 0; offset < totalLen; offset += 64) {
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;
    for (let i = 0; i < 64; i++) {
      let f = 0;
      let g = 0;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const temp = d;
      d = c;
      c = b;
      const sum = (a + f + MD5_K[i] + view.getUint32(offset + g * 4, true)) >>>
        0;
      const rot = ((sum << MD5_S[i]) | (sum >>> (32 - MD5_S[i]))) >>> 0;
      b = (b + rot) >>> 0;
      a = temp;
    }
    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return Array.from(out).map((x) => x.toString(16).padStart(2, "0")).join("");
}

function parseDigestChallenge(header: string): Record<string, string> | null {
  if (!/^Digest\s+/i.test(header)) return null;
  const params: Record<string, string> = {};
  const body = header.replace(/^Digest\s+/i, "");
  const regex = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|([^,\s]+))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(body)) !== null) {
    params[match[1].toLowerCase()] = match[2] ?? match[3] ?? "";
  }
  return params.realm && params.nonce ? params : null;
}

function buildDigestAuthHeader(
  challenge: Record<string, string>,
  method: string,
  uri: string,
  user: string,
  password: string,
): string | null {
  const algo = (challenge.algorithm ?? "MD5").toUpperCase();
  if (algo !== "MD5" && algo !== "MD5-SESS") return null;

  const cnonceBytes = new Uint8Array(8);
  crypto.getRandomValues(cnonceBytes);
  const cnonce = Array.from(cnonceBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const nc = "00000001";

  let ha1 = md5Hex(`${user}:${challenge.realm}:${password}`);
  if (algo === "MD5-SESS") {
    ha1 = md5Hex(`${ha1}:${challenge.nonce}:${cnonce}`);
  }
  const ha2 = md5Hex(`${method}:${uri}`);

  const qopTokens = (challenge.qop ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const useAuthQop = qopTokens.includes("auth");

  const response = useAuthQop
    ? md5Hex(`${ha1}:${challenge.nonce}:${nc}:${cnonce}:auth:${ha2}`)
    : md5Hex(`${ha1}:${challenge.nonce}:${ha2}`);

  const parts = [
    `username="${user.replace(/["\\]/g, "")}"`,
    `realm="${challenge.realm}"`,
    `nonce="${challenge.nonce}"`,
    `uri="${uri}"`,
    `algorithm=${algo}`,
    `response="${response}"`,
  ];
  if (useAuthQop) {
    parts.push("qop=auth", `nc=${nc}`, `cnonce="${cnonce}"`);
  }
  if (challenge.opaque !== undefined) {
    parts.push(`opaque="${challenge.opaque}"`);
  }
  return `Digest ${parts.join(", ")}`;
}

/**
 * LAN-only client for the DoorBird D101S BHA HTTP API.
 * Strictly enforces local IP targets, a 3-second deadline, and `RETURNCODE == 1`.
 */
export class DoorBirdClient {
  private readonly configProvider: () => DoorBirdClientConfig | null;
  private readonly fetchFn: typeof globalThis.fetch;

  constructor(
    configOrProvider:
      | DoorBirdClientConfig
      | (() => DoorBirdClientConfig | null),
    fetchFn: typeof globalThis.fetch = globalThis.fetch.bind(globalThis),
  ) {
    this.configProvider = typeof configOrProvider === "function"
      ? configOrProvider
      : () => configOrProvider;
    this.fetchFn = fetchFn;
  }

  static fromEnv(
    fetchFn: typeof globalThis.fetch = globalThis.fetch.bind(globalThis),
  ): DoorBirdClient {
    return new DoorBirdClient(() => {
      const host = (Deno.env.get("DOORBIRD_IP") ?? "").trim();
      const user = (Deno.env.get("DOORBIRD_USER") ?? "").trim();
      const password = Deno.env.get("DOORBIRD_PASSWORD") ?? "";
      const relay = (Deno.env.get("DOORBIRD_RELAY") ?? DEFAULT_RELAY).trim() ||
        DEFAULT_RELAY;
      if (!host || !user || !password) return null;
      return { host, user, password, relay, timeoutMs: DEFAULT_TIMEOUT_MS };
    }, fetchFn);
  }

  isConfigured(): boolean {
    const cfg = this.configProvider();
    return cfg !== null && Boolean(cfg.host && cfg.user && cfg.password);
  }

  async openDoor(): Promise<DoorBirdOpenResult> {
    const cfg = this.configProvider();
    if (!cfg || !cfg.host || !cfg.user || !cfg.password) {
      throw new DoorBirdError(
        "NOT_CONFIGURED",
        "DoorBird credentials (DOORBIRD_IP / DOORBIRD_USER / DOORBIRD_PASSWORD) are not configured",
      );
    }

    const host = cfg.host.trim();
    if (!isAllowedDoorBirdHost(host)) {
      throw new DoorBirdError(
        "NON_LAN_TARGET",
        `Refusing non-LAN DoorBird address "${host}"`,
      );
    }

    const relay = (cfg.relay ?? DEFAULT_RELAY).trim();
    if (!/^[1-9]\d*$/.test(relay)) {
      throw new DoorBirdError(
        "INVALID_RELAY",
        `Invalid DoorBird relay identifier "${relay}"`,
      );
    }

    const timeoutMs = cfg.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const pathAndQuery = `/bha-api/open-door.cgi?r=${relay}`;
    const url = `http://${host}${pathAndQuery}`;

    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      let response = await this.fetchFn(url, {
        method: "GET",
        headers: {
          Authorization: encodeBasicAuth(cfg.user, cfg.password),
          Accept: "application/json",
        },
        signal: controller.signal,
      });

      // DoorBird lighttpd challenges with HTTP Digest; fall back transparently
      // within the same strict 3s AbortController deadline if Basic returns 401.
      if (response.status === 401) {
        const wwwAuth = response.headers.get("www-authenticate") ?? "";
        await response.body?.cancel().catch(() => {});
        const challenge = parseDigestChallenge(wwwAuth);
        const digestHeader = challenge
          ? buildDigestAuthHeader(
            challenge,
            "GET",
            pathAndQuery,
            cfg.user,
            cfg.password,
          )
          : null;
        if (!digestHeader) {
          throw new DoorBirdError(
            "AUTH_FAILED",
            "DoorBird authentication failed (HTTP 401)",
            401,
          );
        }
        response = await this.fetchFn(url, {
          method: "GET",
          headers: {
            Authorization: digestHeader,
            Accept: "application/json",
          },
          signal: controller.signal,
        });
      }

      if (response.status === 401 || response.status === 403) {
        await response.body?.cancel().catch(() => {});
        throw new DoorBirdError(
          "AUTH_FAILED",
          `DoorBird rejected credentials (HTTP ${response.status})`,
          response.status,
        );
      }

      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        throw new DoorBirdError(
          "HTTP_ERROR",
          `DoorBird returned HTTP ${response.status}`,
          response.status,
        );
      }

      let body: unknown;
      try {
        body = await response.json();
      } catch {
        throw new DoorBirdError(
          "INVALID_RESPONSE",
          "DoorBird returned non-JSON body",
          response.status,
        );
      }

      const bha = (body && typeof body === "object" && "BHA" in body)
        ? (body as { BHA?: { RETURNCODE?: unknown } }).BHA
        : undefined;
      const returnCode =
        bha?.RETURNCODE !== undefined && bha?.RETURNCODE !== null
          ? String(bha.RETURNCODE)
          : "";

      if (returnCode !== "1") {
        throw new DoorBirdError(
          "RELAY_REJECTED",
          `DoorBird relay command did not return RETURNCODE 1 (got "${
            returnCode || "missing"
          }")`,
          response.status,
        );
      }

      return {
        ok: true,
        returnCode: "1",
        durationMs: Date.now() - start,
      };
    } catch (err) {
      if (err instanceof DoorBirdError) throw err;
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === "AbortError") ||
        (err instanceof Error && err.name === "TimeoutError")
      ) {
        throw new DoorBirdError(
          "TIMEOUT",
          `DoorBird request timed out after ${timeoutMs}ms`,
        );
      }
      const message = err instanceof Error ? err.message : String(err);
      throw new DoorBirdError(
        "NETWORK_ERROR",
        `DoorBird LAN request failed: ${message}`,
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
