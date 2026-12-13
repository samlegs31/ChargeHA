import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { eq } from "drizzle-orm";
import { config as configTable } from "../Schema.ts";

export class ConfigRepository {
  private configCache = new Map<string, string | null>();
  private secretCache = new Map<
    string,
    { value: string; isEncrypted: boolean } | null
  >();
  private hasEncryptedCache: boolean | null = null;

  constructor(private db: BetterSQLite3Database) {}

  /** Clear in-memory caches (mainly for tests or manual resets). */
  clearCache(): void {
    this.configCache.clear();
    this.secretCache.clear();
    this.hasEncryptedCache = null;
  }

  async getConfig(key: string): Promise<string | null> {
    if (this.configCache.has(key)) {
      return this.configCache.get(key) ?? null;
    }
    const result = await this.db
      .select({ value: configTable.value })
      .from(configTable)
      .where(eq(configTable.key, key));
    const value = result.length === 0 ? null : result[0].value;
    this.configCache.set(key, value);
    return value;
  }

  async setConfig(key: string, value: string): Promise<void> {
    await this.db
      .insert(configTable)
      .values({ key, value, isEncrypted: 0 })
      .onConflictDoUpdate({
        target: configTable.key,
        set: { value, isEncrypted: 0 },
      });
    this.configCache.set(key, value);
    this.secretCache.set(key, { value, isEncrypted: false });
    if (this.hasEncryptedCache === true) {
      // Overwriting a previously encrypted row with plaintext may leave 0 encrypted rows.
      this.hasEncryptedCache = null;
    }
  }

  async setSecret(
    key: string,
    value: string,
    isEncrypted: boolean,
  ): Promise<void> {
    const encryptedInt = isEncrypted ? 1 : 0;
    await this.db
      .insert(configTable)
      .values({ key, value, isEncrypted: encryptedInt })
      .onConflictDoUpdate({
        target: configTable.key,
        set: { value, isEncrypted: encryptedInt },
      });
    this.configCache.set(key, value);
    this.secretCache.set(key, { value, isEncrypted });
    this.hasEncryptedCache = isEncrypted ? true : null;
  }

  async getSecret(
    key: string,
  ): Promise<{ value: string; isEncrypted: boolean } | null> {
    if (this.secretCache.has(key)) {
      const cached = this.secretCache.get(key) ?? null;
      return cached ? { ...cached } : null;
    }
    const result = await this.db
      .select({
        value: configTable.value,
        isEncrypted: configTable.isEncrypted,
      })
      .from(configTable)
      .where(eq(configTable.key, key));
    const row = result.length === 0 ? null : {
      value: result[0].value,
      isEncrypted: result[0].isEncrypted === 1,
    };
    this.secretCache.set(key, row);
    this.configCache.set(key, row ? row.value : null);
    return row ? { ...row } : null;
  }

  async hasEncryptedRows(): Promise<boolean> {
    if (this.hasEncryptedCache !== null) {
      return this.hasEncryptedCache;
    }
    const result = await this.db
      .select({ key: configTable.key })
      .from(configTable)
      .where(eq(configTable.isEncrypted, 1))
      .limit(1);
    const has = result.length > 0;
    this.hasEncryptedCache = has;
    return has;
  }
}
