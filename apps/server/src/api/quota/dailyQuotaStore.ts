import type { DatabaseSync, StatementSync } from 'node:sqlite';
import { runImmediateTransaction } from '../sqliteDb.js';

// ---------------------------------------------------------------------------
// Atomic SQLite `BEGIN IMMEDIATE` Daily Quota Store (Per-IP + Global Caps)
// ---------------------------------------------------------------------------

export interface DailyReservationResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly utcDay: string;
  readonly ipUsed: number;
  readonly globalUsed: number;
  readonly remainingToday: number;
}

export interface DailyUsageSnapshot {
  readonly utcDay: string;
  readonly ipUsed: number;
  readonly globalUsed: number;
  readonly remainingToday: number;
}

export interface DailyQuotaStoreOptions {
  readonly db: DatabaseSync;
  readonly platformDailyPerIp: number;
  readonly platformDailyGlobalCap: number;
  readonly nowMs: () => number;
}

export class DailyQuotaStore {
  private readonly db: DatabaseSync;
  private readonly platformDailyPerIp: number;
  private readonly platformDailyGlobalCap: number;
  private readonly nowMs: () => number;

  private readonly selectIpStmt: StatementSync;
  private readonly selectGlobalStmt: StatementSync;
  private readonly upsertIpStmt: StatementSync;
  private readonly upsertGlobalStmt: StatementSync;

  constructor(options: DailyQuotaStoreOptions) {
    this.db = options.db;
    this.platformDailyPerIp = options.platformDailyPerIp;
    this.platformDailyGlobalCap = options.platformDailyGlobalCap;
    this.nowMs = options.nowMs;

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS daily_quota_ip (
        utc_day TEXT NOT NULL,
        ip TEXT NOT NULL,
        used INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (utc_day, ip)
      );
      CREATE TABLE IF NOT EXISTS daily_quota_global (
        utc_day TEXT NOT NULL PRIMARY KEY,
        used INTEGER NOT NULL DEFAULT 0
      );
    `);

    this.selectIpStmt = this.db.prepare(
      'SELECT used FROM daily_quota_ip WHERE utc_day = ? AND ip = ?',
    );
    this.selectGlobalStmt = this.db.prepare(
      'SELECT used FROM daily_quota_global WHERE utc_day = ?',
    );
    this.upsertIpStmt = this.db.prepare(
      'INSERT INTO daily_quota_ip (utc_day, ip, used) VALUES (?, ?, 1) ON CONFLICT(utc_day, ip) DO UPDATE SET used = used + 1',
    );
    this.upsertGlobalStmt = this.db.prepare(
      'INSERT INTO daily_quota_global (utc_day, used) VALUES (?, 1) ON CONFLICT(utc_day) DO UPDATE SET used = used + 1',
    );
  }

  getUtcDay(timestampMs: number = this.nowMs()): string {
    return new Date(timestampMs).toISOString().slice(0, 10);
  }

  getDailyUsage(hostIp: string | null, hasPlatformPool: boolean): DailyUsageSnapshot {
    const utcDay = this.getUtcDay();
    const globalRow = this.selectGlobalStmt.get(utcDay) as { used?: number } | undefined;
    const globalUsed = Number(globalRow?.used ?? 0);

    if (!hostIp) {
      return { utcDay, ipUsed: 0, globalUsed, remainingToday: 0 };
    }

    const ipRow = this.selectIpStmt.get(utcDay, hostIp) as { used?: number } | undefined;
    const ipUsed = Number(ipRow?.used ?? 0);
    const remainingToday = hasPlatformPool
      ? Math.max(
          0,
          Math.min(this.platformDailyPerIp - ipUsed, this.platformDailyGlobalCap - globalUsed),
        )
      : 0;

    return { utcDay, ipUsed, globalUsed, remainingToday };
  }

  /**
   * Synchronously reserves 1 unit from BOTH `daily_quota_ip` and `daily_quota_global`
   * inside a `BEGIN IMMEDIATE` transaction. If either cap is reached, zero rows are modified.
   */
  tryReservePlatformDailyUnit(
    hostIp: string | null,
    hasPlatformPool: boolean,
  ): DailyReservationResult {
    const utcDay = this.getUtcDay();
    if (!hasPlatformPool) {
      return {
        ok: false,
        reason: 'platform_key_not_configured',
        utcDay,
        ipUsed: 0,
        globalUsed: 0,
        remainingToday: 0,
      };
    }
    if (!hostIp) {
      return {
        ok: false,
        reason: 'unverified_host_ip',
        utcDay,
        ipUsed: 0,
        globalUsed: 0,
        remainingToday: 0,
      };
    }

    return runImmediateTransaction(this.db, () => {
      const ipRow = this.selectIpStmt.get(utcDay, hostIp) as { used?: number } | undefined;
      const globalRow = this.selectGlobalStmt.get(utcDay) as { used?: number } | undefined;
      const ipUsed = Number(ipRow?.used ?? 0);
      const globalUsed = Number(globalRow?.used ?? 0);

      if (ipUsed >= this.platformDailyPerIp) {
        return {
          ok: false,
          reason: 'ip_daily_quota_exhausted',
          utcDay,
          ipUsed,
          globalUsed,
          remainingToday: 0,
        };
      }
      if (globalUsed >= this.platformDailyGlobalCap) {
        return {
          ok: false,
          reason: 'global_daily_quota_exhausted',
          utcDay,
          ipUsed,
          globalUsed,
          remainingToday: 0,
        };
      }

      this.upsertIpStmt.run(utcDay, hostIp);
      this.upsertGlobalStmt.run(utcDay);

      const nextIpUsed = ipUsed + 1;
      const nextGlobalUsed = globalUsed + 1;
      const remainingToday = Math.max(
        0,
        Math.min(
          this.platformDailyPerIp - nextIpUsed,
          this.platformDailyGlobalCap - nextGlobalUsed,
        ),
      );

      return {
        ok: true,
        utcDay,
        ipUsed: nextIpUsed,
        globalUsed: nextGlobalUsed,
        remainingToday,
      };
    });
  }

  /**
   * Direct helper for deterministic test seeding of daily quota rows.
   */
  seedDailyUsageForTest(params: {
    readonly utcDay?: string;
    readonly ip?: string;
    readonly ipUsed?: number;
    readonly globalUsed?: number;
  }): void {
    const day = params.utcDay ?? this.getUtcDay();
    runImmediateTransaction(this.db, () => {
      if (params.ip !== undefined && params.ipUsed !== undefined) {
        this.db
          .prepare(
            'INSERT INTO daily_quota_ip (utc_day, ip, used) VALUES (?, ?, ?) ON CONFLICT(utc_day, ip) DO UPDATE SET used = excluded.used',
          )
          .run(day, params.ip, Math.max(0, Math.trunc(params.ipUsed)));
      }
      if (params.globalUsed !== undefined) {
        this.db
          .prepare(
            'INSERT INTO daily_quota_global (utc_day, used) VALUES (?, ?) ON CONFLICT(utc_day) DO UPDATE SET used = excluded.used',
          )
          .run(day, Math.max(0, Math.trunc(params.globalUsed)));
      }
    });
  }
}
