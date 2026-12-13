import { loadEnv } from "./lib/loadEnv.ts";
import { bootstrap } from "./bootstrap/bootstrap.ts";

// Load .env (and persistent /app/data/gate.env in Docker) before bootstrap reads it.
await loadEnv();
await loadEnv("/app/data/gate.env");

const { shutdown } = await bootstrap();

Deno.addSignalListener("SIGINT", async () => {
  console.log("\n[Server] Shutting down...");
  await shutdown();
  Deno.exit(0);
});
Deno.addSignalListener("SIGTERM", async () => {
  await shutdown();
  Deno.exit(0);
});
