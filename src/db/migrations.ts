import type { SqliteExecutor } from './sqlitePort';
import {
  ANDROID_CONNECTION_PRAGMAS,
  SCHEMA_VERSION,
  SQLITE_V1_1_DDL,
} from './schema';
import { DEFAULT_SEED_RULES } from './seedRules';

export interface MigrateOptions {
  readonly enableWal?: boolean;
  readonly seedDefaultRules?: boolean;
}

/** Runs idempotent SQLite v1.1 migrations and version-aware provider rule seeding (SCHEMA_VERSION = 1). */
export async function migrateDatabase(
  db: SqliteExecutor,
  options: MigrateOptions = {}
): Promise<void> {
  const { enableWal = true, seedDefaultRules = true } = options;

  if (enableWal) {
    await db.exec(ANDROID_CONNECTION_PRAGMAS);
  } else {
    await db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  }

  const versionRow = await db.getFirst<{ user_version: number }>(
    'PRAGMA user_version'
  );
  const currentVersion = versionRow?.user_version ?? 0;

  if (currentVersion >= SCHEMA_VERSION) {
    const syncRow = await db.getFirst<{ id: number }>(
      'SELECT id FROM sync_metadata WHERE id = 1'
    );
    if (syncRow !== null && !seedDefaultRules) {
      return;
    }
    if (syncRow !== null && seedDefaultRules) {
      const existingRules = await db.getAll<{
        rule_id: string;
        rule_version: number;
      }>('SELECT rule_id, rule_version FROM parser_rules');
      const versionById = new Map(
        existingRules.map((r) => [r.rule_id, r.rule_version])
      );
      const allUpToDate = DEFAULT_SEED_RULES.every((rule) => {
        const curVer = versionById.get(rule.rule_id);
        return curVer !== undefined && curVer >= rule.rule_version;
      });
      if (allUpToDate) {
        return;
      }
    }
  }

  await db.withTransaction(async (tx) => {
    if (currentVersion < SCHEMA_VERSION) {
      await tx.exec(SQLITE_V1_1_DDL);
      await tx.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    } else {
      await tx.exec(SQLITE_V1_1_DDL);
    }

    await tx.run(
      `INSERT OR IGNORE INTO sync_metadata (id, provider, last_synced_at, remote_file_id, schema_version)
       VALUES (1, 'local_only', NULL, NULL, ?)`,
      [SCHEMA_VERSION]
    );

    if (seedDefaultRules) {
      for (const rule of DEFAULT_SEED_RULES) {
        await tx.run(
          `INSERT INTO parser_rules
            (rule_id, package_name, display_name, tx_type, regex_pattern, ignore_pattern, is_active, rule_version)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)
           ON CONFLICT(rule_id) DO UPDATE SET
             package_name = excluded.package_name,
             display_name = excluded.display_name,
             tx_type = excluded.tx_type,
             regex_pattern = excluded.regex_pattern,
             ignore_pattern = excluded.ignore_pattern,
             rule_version = excluded.rule_version
           WHERE parser_rules.rule_version < excluded.rule_version`,
          [
            rule.rule_id,
            rule.package_name,
            rule.display_name,
            rule.tx_type,
            rule.regex_pattern,
            rule.ignore_pattern,
            rule.rule_version,
          ]
        );
      }
    }
  });
}
