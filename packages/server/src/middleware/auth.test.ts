import { beforeEach, describe, it } from "@std/testing/bdd";
import { expect } from "@std/expect";
import { FakeTime } from "@std/testing/time";
import { Hono } from "hono";
import { createAuthMiddleware, hstsMiddleware, isHttps } from "./auth.ts";
import { makeSession, setupAuthApp } from "../test-helpers/authHarness.ts";
import { throwingMock } from "../test-helpers/throwingMock.ts";
import type { AuthService } from "../services/AuthService.ts";
import type { ConfigService } from "../services/ConfigService.ts";
import type { InternalConfig } from "@chargeha/shared/configSections";
import type { Logger } from "../lib/Logger.ts";

// ── isHttps ─────────────────────────────────────────────────────────────────

describe("isHttps()", () => {
  it("ignores X-Forwarded-Proto from an untrusted client", () => {
    const req = new Request("http://localhost/test", {
      headers: { "X-Forwarded-Proto": "https" },
    });
    expect(isHttps(req)).toBe(false);
  });

  it("accepts X-Forwarded-Proto from a loopback proxy", () => {
    const req = new Request("http://localhost/test", {
      headers: {
        "X-Forwarded-Proto": "https",
        "X-Evsolar-Remote-Ip": "127.0.0.1",
      },
    });
    expect(isHttps(req)).toBe(true);
  });

  it("accepts X-Forwarded-Proto from an explicitly configured trusted proxy", () => {
    Deno.env.set("TRUSTED_PROXY_IPS", "192.168.1.10");
    const req = new Request("http://localhost/test", {
      headers: {
        "X-Forwarded-Proto": "https",
        "X-Evsolar-Remote-Ip": "192.168.1.10",
      },
    });
    expect(isHttps(req)).toBe(true);
    Deno.env.delete("TRUSTED_PROXY_IPS");
  });

  it("returns true when URL scheme is https", () => {
    const req = new Request("https://example.com/test");
    expect(isHttps(req)).toBe(true);
  });

  it("returns false for plain http with no X-Forwarded-Proto", () => {
    const req = new Request("http://localhost/test");
    expect(isHttps(req)).toBe(false);
  });
});

// ── hstsMiddleware ──────────────────────────────────────────────────────────

describe("hstsMiddleware()", () => {
  it("adds HSTS header when request is over HTTPS", async () => {
    const app = new Hono();
    app.use(hstsMiddleware());
    app.get("/test", (c) => c.text("ok"));

    const res = await app.request("/test", {
      headers: {
        "X-Forwarded-Proto": "https",
        "X-Evsolar-Remote-Ip": "127.0.0.1",
      },
    });

    expect(res.headers.get("Strict-Transport-Security")).toBe(
      "max-age=63072000; includeSubDomains",
    );
  });

  it("does not add HSTS header on plain HTTP", async () => {
    const app = new Hono();
    app.use(hstsMiddleware());
    app.get("/test", (c) => c.text("ok"));

    const res = await app.request("/test");
    expect(res.headers.get("Strict-Transport-Security")).toBeNull();
  });
});

// ── createAuthMiddleware ────────────────────────────────────────────────────

describe("createAuthMiddleware()", () => {
  beforeEach(() => {
    Deno.env.delete("RESET_AUTH");
    Deno.env.delete("TRUSTED_PROXY_IPS");
  });

  describe("auth_mode === 'none'", () => {
    it("skips auth and passes through", async () => {
      const { app } = setupAuthApp({ authMode: "none" });

      const res = await app.request("/protected");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ ok: true });
    });
  });

  describe("RESET_AUTH env var", () => {
    it("skips auth and sets X-Auth-Warning header", async () => {
      Deno.env.set("RESET_AUTH", "true");
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/protected");
      expect(res.status).toBe(200);
      expect(res.headers.get("X-Auth-Warning")).toBe("disabled");
    });

    it("does not skip when RESET_AUTH is not 'true'", async () => {
      Deno.env.set("RESET_AUTH", "false");
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/protected");
      expect(res.status).toBe(401);
    });
  });

  describe("exempt paths", () => {
    it("allows GET /health without auth", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/health");
      expect(res.status).toBe(200);
    });

    it("allows GET /auth/oidc/login without auth", async () => {
      const { app } = setupAuthApp({ authMode: "oidc" });

      const res = await app.request("/auth/oidc/login");
      expect(res.status).toBe(200);
    });

    it("allows GET /auth/oidc/callback without auth", async () => {
      const { app } = setupAuthApp({ authMode: "oidc" });

      const res = await app.request("/auth/oidc/callback");
      expect(res.status).toBe(200);
    });

    it("allows Tesla OAuth callback without auth", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request(
        "/api/vehicle/tesla/callback?code=abc&state=xyz",
      );
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("tesla callback");
    });

    it("allows GET / (the SPA shell) without auth", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/");
      expect(res.status).toBe(200);
    });

    it("allows GET /login without auth", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/login");
      expect(res.status).toBe(200);
    });

    it("does not exempt other document paths — redirects them to /login", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/settings", {
        headers: { Accept: "text/html" },
      });
      expect(res.status).toBe(302);
      expect(res.headers.get("Location")).toBe("/login");
    });

    it("keeps JSON 401 for unauthenticated data requests", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/trpc/config.get", {
        headers: { Accept: "application/json" },
      });
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Unauthorized" });
    });

    it("allows GET /.well-known/* without auth", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/.well-known/openid-configuration");
      expect(res.status).toBe(200);
    });

    it("allows /trpc/auth.login without auth", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/trpc/auth.login", { method: "POST" });
      expect(res.status).toBe(200);
    });

    it("allows /trpc/auth.session without auth", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/trpc/auth.session");
      expect(res.status).toBe(200);
    });

    it("does not exempt non-auth tRPC paths", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      for (
        const path of [
          "/trpc/config.get",
          "/trpc/health.regulation",
          "/trpc/auth.session,health.regulation",
        ]
      ) {
        const res = await app.request(path);
        expect(res.status).toBe(401);
      }
    });

    it("allows static .js assets without auth", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/assets/app.js");
      expect(res.status).toBe(200);
    });

    it("allows static .css assets without auth", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/assets/style.css");
      expect(res.status).toBe(200);
    });

    it("allows static .svg assets without auth", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/logo.svg");
      expect(res.status).toBe(200);
    });

    it("does not exempt /health for POST", async () => {
      // /health is only exempt for GET — POST should require auth.
      const { app } = setupAuthApp({
        authMode: "local",
        extraRoutes: (a) => {
          a.post("/health", (c) => c.json({ healthy: true }));
        },
      });

      const res = await app.request("/health", { method: "POST" });
      expect(res.status).toBe(401);
    });
  });

  describe("session validation", () => {
    it("allows request with valid session cookie", async () => {
      const session = makeSession();
      const { app } = setupAuthApp({
        authMode: "local",
        validateSession: (id) => {
          expect(id).toBe("sess-abc");
          return Promise.resolve(session);
        },
      });

      const res = await app.request("/protected", {
        headers: { Cookie: "session_id=sess-abc" },
      });
      expect(res.status).toBe(200);
    });

    it("returns 401 when session cookie is missing", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/protected");
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body).toEqual({ error: "Unauthorized" });
    });

    it("returns 401 when session is expired/invalid", async () => {
      const { app } = setupAuthApp({
        authMode: "local",
        validateSession: () => Promise.resolve(null),
      });

      const res = await app.request("/protected", {
        headers: { Cookie: "session_id=expired-sess" },
      });
      expect(res.status).toBe(401);
    });

    it("returns 401 when session cookie has wrong name", async () => {
      const { app } = setupAuthApp({ authMode: "local" });

      const res = await app.request("/protected", {
        headers: { Cookie: "other_cookie=sess-abc" },
      });
      expect(res.status).toBe(401);
    });

    it("parses session_id from multiple cookies", async () => {
      const session = makeSession();
      const { app } = setupAuthApp({
        authMode: "local",
        validateSession: (id) => {
          expect(id).toBe("sess-multi");
          return Promise.resolve(session);
        },
      });

      const res = await app.request("/protected", {
        headers: { Cookie: "other=val; session_id=sess-multi; another=val2" },
      });
      expect(res.status).toBe(200);
    });

    it("rate-limits duplicate Auth rejected warn logs per client/path while still returning 401", async () => {
      using time = new FakeTime(Date.parse("2026-12-15T12:00:00.000Z"));
      const warnings: string[] = [];
      const app = new Hono();
      app.use(
        "*",
        createAuthMiddleware({
          authService: throwingMock<AuthService>("AuthService", {
            validateSession: () => Promise.resolve(null),
          }),
          configService: throwingMock<ConfigService>("ConfigService", {
            getInternal: () =>
              Promise.resolve(
                { authMode: "local" } as unknown as InternalConfig,
              ),
          }),
          logger: throwingMock<Logger>("Logger", {
            warn: (msg: string) => warnings.push(msg),
            info: () => {},
            debug: () => {},
            error: () => {},
          }),
        }),
      );
      app.get("/trpc/stats.get", (c) => c.json({ ok: true }));

      // Burst of 5 unauthenticated polling requests from same client IP
      for (let i = 0; i < 5; i++) {
        const res = await app.request("/trpc/stats.get", {
          headers: { "X-Evsolar-Remote-Ip": "192.168.1.42" },
        });
        expect(res.status).toBe(401);
        time.tick(1_000);
      }
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toBe("Auth rejected: GET /trpc/stats.get");

      // After 60s window elapses, next rejection logs again with suppressed count
      time.tick(60_000);
      const resAfter = await app.request("/trpc/stats.get", {
        headers: { "X-Evsolar-Remote-Ip": "192.168.1.42" },
      });
      expect(resAfter.status).toBe(401);
      expect(warnings).toHaveLength(2);
      expect(warnings[1]).toBe(
        "Auth rejected: GET /trpc/stats.get (+4 suppressed in last 60s)",
      );
    });
  });

  describe("auth_mode === 'oidc'", () => {
    it("requires session for protected routes", async () => {
      const { app } = setupAuthApp({ authMode: "oidc" });

      const res = await app.request("/protected");
      expect(res.status).toBe(401);
    });

    it("allows oidc routes without session", async () => {
      const { app } = setupAuthApp({ authMode: "oidc" });

      const res = await app.request("/auth/oidc/login");
      expect(res.status).toBe(200);
    });
  });
});
