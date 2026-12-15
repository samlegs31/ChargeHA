import type { MiddlewareHandler } from "hono";
import type { AuthService } from "../services/AuthService.ts";
import type { ConfigService } from "../services/ConfigService.ts";
import type { Logger } from "../lib/Logger.ts";

/** Dependencies for the auth middleware. */
export interface AuthMiddlewareDeps {
  authService: AuthService;
  configService: ConfigService;
  logger: Logger;
}

/** Route families that bypass auth checks entirely. */
const EXEMPT_PREFIXES = [
  "GET /auth/oidc/",
  "GET /.well-known/",
] as const;

/** Exact paths that bypass auth. */
const EXEMPT_EXACT = [
  "GET /",
  "GET /login",
  "GET /manifest.json",
  "GET /health",
] as const;

/** Exact tRPC procedures that may be called without a session. */
const PUBLIC_TRPC_PROCEDURES = new Set(["auth.login", "auth.session"]);

/** Static asset extensions that bypass auth for non-API GET requests. */
const STATIC_EXTENSIONS = [
  ".js",
  ".css",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".svg",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".map",
] as const;

const LOOPBACK_PROXY_IPS = new Set(["127.0.0.1", "::1"]);
const AUTH_REJECT_LOG_WINDOW_MS = 60_000;
const AUTH_REJECT_LOG_MAX_KEYS = 256;

function isTrustedProxyRequest(req: Request): boolean {
  const remoteIp = req.headers.get("x-evsolar-remote-ip");
  if (!remoteIp) return false;
  if (LOOPBACK_PROXY_IPS.has(remoteIp)) return true;

  const configured = (Deno.env.get("TRUSTED_PROXY_IPS") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return configured.includes(remoteIp);
}

/**
 * Detect whether the incoming request arrived over HTTPS.
 * The URL scheme is authoritative for direct HTTPS requests. A forwarded
 * scheme is accepted only from a trusted proxy peer, never from an arbitrary
 * client header.
 */
export function isHttps(req: Request): boolean {
  if (new URL(req.url).protocol === "https:") return true;
  return isTrustedProxyRequest(req) &&
    req.headers.get("x-forwarded-proto") === "https";
}

/** Allow a plugin's top-level OAuth-style callback without naming the plugin. */
function isVehiclePluginCallback(method: string, path: string): boolean {
  if (method !== "GET") return false;
  const segments = path.split("/").filter(Boolean);
  return segments.length === 4 && segments[0] === "api" &&
    segments[1] === "vehicle" && segments[3] === "callback";
}

/**
 * A tRPC batch is public only when every requested procedure is explicitly
 * public. Exact matching prevents both mixed public/private batches and names
 * that merely start with a public procedure such as `auth.sessionPrivate`.
 */
function isPublicTrpcPath(path: string): boolean {
  const trpcPrefix = "/trpc/";
  if (!path.startsWith(trpcPrefix)) return false;
  const procedures = path.slice(trpcPrefix.length).split(",");
  return procedures.length > 0 &&
    procedures.every((procedure) => PUBLIC_TRPC_PROCEDURES.has(procedure));
}

function isStaticAssetRequest(method: string, path: string): boolean {
  if (method !== "GET") return false;
  if (
    path.startsWith("/api/") || path.startsWith("/trpc/") ||
    path.startsWith("/auth/")
  ) {
    return false;
  }
  return STATIC_EXTENSIONS.some((ext) => path.endsWith(ext));
}

/** Check whether a path is exempt from auth. */
function isExemptPath(method: string, path: string): boolean {
  if (EXEMPT_EXACT.some((exact) => exact === `${method} ${path}`)) {
    return true;
  }
  if (isVehiclePluginCallback(method, path)) return true;

  const matchesPrefix = EXEMPT_PREFIXES.some((prefix) => {
    const [exemptMethod, exemptPath] = prefix.split(" ", 2);
    return method === exemptMethod && path.startsWith(exemptPath);
  });
  if (matchesPrefix) return true;

  // tRPC uses GET for queries and POST for mutations, so the exemption is
  // limited to those methods and procedure-exact.
  if ((method === "GET" || method === "POST") && isPublicTrpcPath(path)) {
    return true;
  }

  if (isStaticAssetRequest(method, path)) return true;

  return false;
}

/**
 * Hono middleware that adds Strict-Transport-Security header
 * only when the request arrived over HTTPS.
 */
export function hstsMiddleware(): MiddlewareHandler {
  return async function hsts(c, next) {
    await next();
    if (isHttps(c.req.raw)) {
      c.res.headers.set(
        "Strict-Transport-Security",
        "max-age=63072000; includeSubDomains",
      );
    }
  };
}

/**
 * Create the session-based auth middleware.
 *
 * Check order:
 * 1. auth_mode === "none" → skip
 * 2. RESET_AUTH env var → skip + X-Auth-Warning header
 * 3. exempt path → skip
 * 4. valid session cookie → attach to context, continue
 * 5. otherwise → 401
 */
export function createAuthMiddleware(
  deps: AuthMiddlewareDeps,
): MiddlewareHandler {
  const { authService, configService, logger } = deps;
  const rejectedLogState = new Map<
    string,
    { lastLoggedAtMs: number; suppressed: number }
  >();

  const logAuthRejected = (remoteIp: string, method: string, path: string) => {
    const key = `${remoteIp}|${method}|${path}`;
    const nowMs = Date.now();
    const prev = rejectedLogState.get(key);
    if (prev && nowMs - prev.lastLoggedAtMs < AUTH_REJECT_LOG_WINDOW_MS) {
      prev.suppressed++;
      return;
    }
    const suppressed = prev?.suppressed ?? 0;
    if (!prev && rejectedLogState.size >= AUTH_REJECT_LOG_MAX_KEYS) {
      const oldestKey = rejectedLogState.keys().next().value;
      if (oldestKey !== undefined) rejectedLogState.delete(oldestKey);
    }
    rejectedLogState.set(key, { lastLoggedAtMs: nowMs, suppressed: 0 });
    const suffix = suppressed > 0
      ? ` (+${suppressed} suppressed in last 60s)`
      : "";
    logger.warn(`Auth rejected: ${method} ${path}${suffix}`);
  };

  return async function authMiddleware(c, next) {
    // 1. Check auth_mode
    const internal = await configService.getInternal();
    const authMode = internal.authMode;
    if (authMode === "none") {
      return next();
    }

    // 2. Check RESET_AUTH env var
    const resetAuth = Deno.env.get("RESET_AUTH");
    if (resetAuth === "true") {
      await next();

      c.res.headers.set("X-Auth-Warning", "disabled");
      return;
    }

    // 3. Check exempt paths
    const method = c.req.method;
    const path = new URL(c.req.url).pathname;
    if (isExemptPath(method, path)) {
      return next();
    }

    // 4. Check session cookie
    const cookieHeader = c.req.header("Cookie");
    const sessionId = parseCookieValue(cookieHeader, "session_id");

    if (sessionId) {
      const session = await authService.validateSession(sessionId);
      if (session) {
        // Attach session to Hono context for downstream handlers

        c.set("session", session);
        return next();
      }
    }

    // 5. No valid session. Browser navigations (document requests) are sent
    //    to the login page; data requests get a JSON 401.
    const remoteIp = c.req.raw.headers.get("x-evsolar-remote-ip") ?? "unknown";
    logAuthRejected(remoteIp, method, path);
    const acceptsHtml = c.req.header("Accept")?.includes("text/html") ?? false;
    if (method === "GET" && acceptsHtml) {
      return c.redirect("/login", 302);
    }
    return c.json({ error: "Unauthorized" }, 401);
  };
}

/** Parse a single cookie value from a Cookie header string. */
function parseCookieValue(
  cookieHeader: string | undefined,
  name: string,
): string | null {
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(";");
  const match = cookies.find((cookie) => {
    const [key] = cookie.trim().split("=");
    return key === name;
  });
  if (!match) return null;
  const [, ...rest] = match.trim().split("=");
  return rest.join("="); // handle values with '=' in them
}
