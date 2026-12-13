/// <reference lib="deno.ns" />
import type { PluginDependencies } from "@chargeha/server/bootstrap/PluginDependencies";
import type { Logger } from "@chargeha/server/lib/Logger";

/**
 * Manages the tesla-http-proxy process lifecycle.
 * Extracts the private key from the DB, writes it to a temp file,
 * and spawns the proxy process. Can be started at boot or after
 * the wizard generates/imports keys.
 */
const PROXY_HEALTHY_RUN_MS = 60_000;
const PROXY_RESTART_BASE_DELAY_MS = 5_000;
const PROXY_RESTART_MAX_DELAY_MS = 60_000;
const PROXY_MAX_CONSECUTIVE_CRASHES = 5;

export class TeslaProxyManager {
  private process: Deno.ChildProcess | null = null;
  private pemPath: string | null = null;
  private stopping = false;
  private startedAtMs = 0;
  private consecutiveCrashes = 0;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private deps: PluginDependencies,
    private logger: Logger,
    private binaryPath = "tesla-http-proxy",
    private port = 4443,
  ) {}

  /** Returns true if the proxy process is currently running. */
  get isRunning(): boolean {
    return this.process !== null;
  }

  /**
   * Try to start the proxy. Reads the private key from the DB,
   * writes it to a temp file, generates TLS certs if needed,
   * and spawns tesla-http-proxy.
   *
   * No-ops if already running or no key exists in the DB.
   */
  async start(): Promise<boolean> {
    this.stopping = false;
    this.clearRestartTimer();

    if (this.process) {
      this.logger.debug("Tesla proxy already running, skipping start");
      return true;
    }

    // Read private key from DB
    const privateKeyPem = await this.deps.getSecret("ec_private_key");

    if (!privateKeyPem) {
      this.logger.info(
        "No Tesla private key in DB, skipping proxy start",
      );
      return false;
    }

    this.logger.info("Tesla private key found in DB, starting proxy...");

    // Write PEM to a temp file
    const tempDir = await Deno.makeTempDir({ prefix: "chargeha-proxy-" });
    this.pemPath = `${tempDir}/private-key.pem`;
    await Deno.writeTextFile(this.pemPath, privateKeyPem);

    // Generate self-signed TLS certs for the proxy
    this.logger.info("Generating self-signed TLS certs for proxy...");
    const certPath = `${tempDir}/cert.pem`;
    const tlsKeyPath = `${tempDir}/tls-key.pem`;
    await this.generateTlsCerts(certPath, tlsKeyPath);

    // Spawn tesla-http-proxy
    try {
      const cmd = new Deno.Command(this.binaryPath, {
        args: [
          "-key-file",
          this.pemPath,
          "-cert",
          certPath,
          "-tls-key",
          tlsKeyPath,
          "-host",
          "127.0.0.1",
          "-port",
          String(this.port),
          "-timeout",
          "30s",
        ],
        stdout: "piped",
        stderr: "piped",
      });

      const proc = cmd.spawn();
      this.process = proc;
      this.startedAtMs = Date.now();
      this.logger.info(
        `Tesla HTTP proxy started on 127.0.0.1:${this.port} (PID ${proc.pid})`,
      );

      // Drain both stdout and stderr in background so pipe buffers never stall
      this.pipeOutput(proc);

      // Monitor for unexpected exit and auto-restart with bounded backoff
      proc.status.then((status: Deno.CommandStatus) => {
        if (this.process === proc) {
          this.process = null;
        }
        if (this.stopping) return;

        const uptimeMs = Date.now() - this.startedAtMs;
        if (uptimeMs >= PROXY_HEALTHY_RUN_MS) {
          this.consecutiveCrashes = 0;
        }
        this.consecutiveCrashes++;
        this.logger.warn(
          `Tesla HTTP proxy exited unexpectedly with code ${status.code} (crash #${this.consecutiveCrashes})`,
        );
        void this.cleanupTempFiles().then(() => this.scheduleCrashRestart());
      });

      return true;
    } catch (err) {
      // tesla-http-proxy binary not found (dev environment without Docker)
      if (err instanceof Deno.errors.NotFound) {
        this.logger.warn(
          `tesla-http-proxy binary not found at "${this.binaryPath}", skipping proxy start`,
        );
      } else {
        this.logger.error(
          `Failed to start Tesla HTTP proxy: ${
            err instanceof Error ? err.message : err
          }`,
        );
      }
      await this.cleanupTempFiles();
      return false;
    }
  }

  /** Stop the proxy process and clean up temp files. */
  async stop(): Promise<void> {
    this.stopping = true;
    this.clearRestartTimer();
    this.consecutiveCrashes = 0;
    if (this.process) {
      const proc = this.process;
      this.process = null;
      try {
        proc.kill("SIGTERM");
        await proc.status;
      } catch (error) {
        // Process already exited
        this.logger.debug(`Process already exited: ${error}`);
      }
      this.logger.info("Tesla HTTP proxy stopped");
    }
    await this.cleanupTempFiles();
  }

  /** Restart the proxy (e.g. after key regeneration). */
  async restart(): Promise<boolean> {
    this.logger.info("Restarting Tesla HTTP proxy...");
    await this.stop();
    return await this.start();
  }

  private clearRestartTimer(): void {
    if (this.restartTimer !== null) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  private scheduleCrashRestart(): void {
    if (this.stopping || this.process) return;
    if (this.consecutiveCrashes > PROXY_MAX_CONSECUTIVE_CRASHES) {
      this.logger.error(
        `Tesla HTTP proxy crashed ${this.consecutiveCrashes} times consecutively — auto-restart paused`,
      );
      return;
    }
    const delayMs = Math.min(
      PROXY_RESTART_MAX_DELAY_MS,
      PROXY_RESTART_BASE_DELAY_MS * Math.pow(3, this.consecutiveCrashes - 1),
    );
    this.logger.info(
      `Scheduling Tesla HTTP proxy restart in ${Math.round(delayMs / 1000)}s`,
    );
    this.clearRestartTimer();
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (!this.stopping && !this.process) {
        void this.start();
      }
    }, delayMs);
  }

  private async generateTlsCerts(
    certPath: string,
    keyPath: string,
  ): Promise<void> {
    const cmd = new Deno.Command("openssl", {
      args: [
        "req",
        "-x509",
        "-newkey",
        "ec",
        "-pkeyopt",
        "ec_paramgen_curve:secp521r1",
        "-nodes",
        "-keyout",
        keyPath,
        "-out",
        certPath,
        "-days",
        "365",
        "-subj",
        "/CN=localhost",
      ],
      stdout: "null",
      stderr: "null",
    });
    const result = await cmd.output();
    if (!result.success) {
      throw new Error("Failed to generate TLS certificates for Tesla proxy");
    }
  }

  private pipeOutput(process: Deno.ChildProcess): void {
    const drainStream = async (
      stream: ReadableStream<Uint8Array>,
      label: "stdout" | "stderr",
    ) => {
      const decoder = new TextDecoder();
      try {
        await stream.pipeTo(
          new WritableStream({
            write: (chunk) => {
              const text = decoder.decode(chunk, { stream: true }).trim();
              if (text) this.logger.info(`[tesla-proxy] ${text}`);
            },
          }),
        );
      } catch (error) {
        this.logger.debug(`Proxy ${label} pipe ended: ${error}`);
      }
    };

    void drainStream(process.stderr, "stderr");
    void drainStream(process.stdout, "stdout");
  }

  private async cleanupTempFiles(): Promise<void> {
    if (this.pemPath) {
      try {
        const dir = this.pemPath.replace(/\/[^/]+$/, "");
        await Deno.remove(dir, { recursive: true });
      } catch (error) {
        // Already cleaned up
        this.logger.debug(`Temp file cleanup skipped: ${error}`);
      }
      this.pemPath = null;
    }
  }
}
