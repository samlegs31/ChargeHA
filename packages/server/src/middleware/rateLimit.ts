/**
 * In-memory rate limiter with escalating lockout for login brute-force protection.
 *
 * After 5 failed attempts for an IP, locks out for 1 minute.
 * Each subsequent failed attempt after unlock doubles the lockout
 * (2 min, 4 min, capped at 15 min).
 * Counter resets on successful login or when RateLimiter is re-instantiated.
 */

const MAX_ATTEMPTS = 5;
const INITIAL_LOCKOUT_MS = 60_000; // 1 minute
const MAX_LOCKOUT_MS = 15 * 60_000; // 15 minutes
const MAX_TRACKED_IPS = 1_024;
const RECORD_TTL_MS = 60 * 60_000; // 1 hour

interface AttemptRecord {
  failures: number;
  lockedUntil: number; // epoch ms, 0 = not locked
  lockoutMs: number; // current lockout duration (doubles each time)
  lastAttemptAt: number; // epoch ms for TTL eviction
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfter?: number; // seconds until lockout expires
}

export class RateLimiter {
  private records = new Map<string, AttemptRecord>();

  /**
   * Extract client IP for brute-force limiting.
   *
   * The TCP peer address is authoritative by default. X-Forwarded-For is only
   * consulted when the caller explicitly marks the peer as a trusted proxy;
   * otherwise a client could rotate a spoofed header to bypass the limiter.
   *
   * When trusted, traverses X-Forwarded-For right-to-left and picks the
   * rightmost non-proxy hop so attacker-prepended entries cannot spoof the IP.
   */
  extractIp(
    headers: { get(name: string): string | null },
    remoteAddr?: string,
    trustForwarded = false,
    isTrustedProxy?: (ip: string) => boolean,
  ): string {
    if (trustForwarded) {
      const forwarded = headers.get("x-forwarded-for");
      if (forwarded) {
        const hops = forwarded
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean);
        if (hops.length > 0) {
          for (let i = hops.length - 1; i >= 0; i--) {
            if (!isTrustedProxy?.(hops[i])) return hops[i];
          }
          return hops[0];
        }
      }
    }
    return remoteAddr ?? "unknown";
  }

  /**
   * Check whether a request from this IP is allowed.
   * Returns { allowed: true } if OK, or { allowed: false, retryAfter } if locked out.
   */
  check(ip: string): RateLimitResult {
    const record = this.records.get(ip);
    if (!record) return { allowed: true };

    const now = Date.now();
    if (record.lockedUntil > 0) {
      if (now < record.lockedUntil) {
        const retryAfter = Math.ceil((record.lockedUntil - now) / 1000);
        return { allowed: false, retryAfter };
      }
      // Lockout expired — allow the attempt (but don't reset failures yet)
    }

    if (
      now - record.lastAttemptAt >= RECORD_TTL_MS &&
      (record.lockedUntil === 0 || now >= record.lockedUntil)
    ) {
      this.records.delete(ip);
    }

    return { allowed: true };
  }

  /**
   * Record a failed login attempt for this IP.
   * After MAX_ATTEMPTS failures, triggers lockout with escalating duration.
   */
  recordFailure(ip: string): void {
    const now = Date.now();
    const existing = this.records.get(ip);
    if (!existing && this.records.size >= MAX_TRACKED_IPS) {
      this.prune(now);
      if (this.records.size >= MAX_TRACKED_IPS) {
        let evictKey: string | undefined;
        for (const [key, rec] of this.records) {
          if (rec.lockedUntil === 0 || now >= rec.lockedUntil) {
            evictKey = key;
            break;
          }
        }
        evictKey ??= this.records.keys().next().value;
        if (evictKey !== undefined) this.records.delete(evictKey);
      }
    }

    const record = existing ?? {
      failures: 0,
      lockedUntil: 0,
      lockoutMs: 0,
      lastAttemptAt: now,
    };
    if (!existing) this.records.set(ip, record);

    record.failures++;
    record.lastAttemptAt = now;

    if (record.failures >= MAX_ATTEMPTS) {
      // Escalate lockout: first time = INITIAL, then double, capped at MAX
      const nextLockout = record.lockoutMs === 0
        ? INITIAL_LOCKOUT_MS
        : Math.min(record.lockoutMs * 2, MAX_LOCKOUT_MS);

      record.lockoutMs = nextLockout;
      record.lockedUntil = now + nextLockout;
    }
  }

  private prune(now: number): void {
    for (const [key, rec] of this.records) {
      if (
        now - rec.lastAttemptAt >= RECORD_TTL_MS &&
        (rec.lockedUntil === 0 || now >= rec.lockedUntil)
      ) {
        this.records.delete(key);
      }
    }
  }

  /**
   * Record a successful login — resets the counter for this IP.
   */
  recordSuccess(ip: string): void {
    this.records.delete(ip);
  }
}
