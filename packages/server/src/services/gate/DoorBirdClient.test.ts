import { describe, it } from "@std/testing/bdd";
import { expect } from "@std/expect";
import {
  DoorBirdClient,
  DoorBirdError,
  isAllowedDoorBirdHost,
} from "./DoorBirdClient.ts";

describe("DoorBirdClient (LAN-only, Basic/Digest Auth, 3s timeout, RETURNCODE=1)", () => {
  it("allows only private LAN IPv4 addresses and localhost", () => {
    expect(isAllowedDoorBirdHost("192.168.1.50")).toBe(true);
    expect(isAllowedDoorBirdHost("10.0.0.42")).toBe(true);
    expect(isAllowedDoorBirdHost("172.16.5.10")).toBe(true);
    expect(isAllowedDoorBirdHost("127.0.0.1:18080")).toBe(true);

    expect(isAllowedDoorBirdHost("8.8.8.8")).toBe(false);
    expect(isAllowedDoorBirdHost("doorbird.example.com")).toBe(false);
    expect(isAllowedDoorBirdHost("172.32.0.1")).toBe(false);
    expect(isAllowedDoorBirdHost("192.168.1.50/evil")).toBe(false);
  });

  it("refuses non-LAN targets before making any network request", async () => {
    let called = false;
    const client = new DoorBirdClient(
      { host: "93.184.216.34", user: "u", password: "p" },
      () => {
        called = true;
        return Promise.resolve(new Response("nope"));
      },
    );

    await expect(client.openDoor()).rejects.toThrow(DoorBirdError);
    expect(called).toBe(false);
  });

  it("opens relay r=1 via HTTP Basic Auth against local HTTP server and validates RETURNCODE=1", async () => {
    const server = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      (req) => {
        const url = new URL(req.url);
        expect(url.pathname).toBe("/bha-api/open-door.cgi");
        expect(url.searchParams.get("r")).toBe("1");
        const auth = req.headers.get("authorization");
        if (auth !== `Basic ${btoa("doorbird0001:secret123")}`) {
          return new Response("Unauthorized", { status: 401 });
        }
        return Response.json({ BHA: { RETURNCODE: "1" } });
      },
    );

    try {
      const port = (server.addr as Deno.NetAddr).port;
      const client = new DoorBirdClient({
        host: `127.0.0.1:${port}`,
        user: "doorbird0001",
        password: "secret123",
        relay: "1",
        timeoutMs: 3000,
      });
      const res = await client.openDoor();
      expect(res.ok).toBe(true);
      expect(res.returnCode).toBe("1");
    } finally {
      await server.shutdown();
    }
  });

  it("falls back transparently to HTTP Digest Auth when challenged by DoorBird lighttpd", async () => {
    let requests = 0;
    const server = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      (req) => {
        requests++;
        const auth = req.headers.get("authorization") ?? "";
        if (!auth.startsWith("Digest ")) {
          return new Response("Unauthorized", {
            status: 401,
            headers: {
              "WWW-Authenticate":
                'Digest realm="DoorBird Station", charset="UTF-8", algorithm=MD5, nonce="6b1e9a35:abcdef", qop="auth"',
            },
          });
        }
        expect(auth).toContain('username="doorbird0001"');
        expect(auth).toContain('uri="/bha-api/open-door.cgi?r=1"');
        expect(auth).toContain("qop=auth");
        return Response.json({ BHA: { RETURNCODE: 1 } });
      },
    );

    try {
      const port = (server.addr as Deno.NetAddr).port;
      const client = new DoorBirdClient({
        host: `127.0.0.1:${port}`,
        user: "doorbird0001",
        password: "secret123",
      });
      const res = await client.openDoor();
      expect(res.ok).toBe(true);
      expect(requests).toBe(2);
    } finally {
      await server.shutdown();
    }
  });

  it("rejects RETURNCODE != 1 and enforces strict timeout", async () => {
    const badCodeClient = new DoorBirdClient(
      { host: "192.168.1.50", user: "u", password: "p" },
      () => Promise.resolve(Response.json({ BHA: { RETURNCODE: "0" } })),
    );
    await expect(badCodeClient.openDoor()).rejects.toThrow(/RETURNCODE 1/);

    const slowServer = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      async (_req) => {
        await new Promise((r) => setTimeout(r, 400));
        return Response.json({ BHA: { RETURNCODE: "1" } });
      },
    );

    try {
      const port = (slowServer.addr as Deno.NetAddr).port;
      const timeoutClient = new DoorBirdClient({
        host: `127.0.0.1:${port}`,
        user: "u",
        password: "p",
        timeoutMs: 80,
      });
      await expect(timeoutClient.openDoor()).rejects.toThrow(/timed out/);
    } finally {
      await slowServer.shutdown();
    }
  });
});
