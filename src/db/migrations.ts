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

/** Runs idempotent SQLite v1.1 migrations and optional initial provider rule seeding. */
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

  await db.withTransaction(async () => {
    if (currentVersion < SCHEMA_VERSION) {
      await db.exec(SQLITE_V1_1_DDL);
      await db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    } else {
      await db.exec(SQLITE_V1_1_DDL);
    }

    await db.run(
      `INSERT OR IGNORE INTO sync_metadata (id, provider, last_synced_at, remote_file_id, schema_version)
       VALUES (1, 'local_only', NULL, NULL, ?)`,
      [SCHEMA_VERSION]
    );

    if (seedDefaultRules) {
      for (const rule of DEFAULT_SEED_RULES) {
        await db.run(
          `INSERT OR IGNORE INTO parser_rules
            (rule_id, package_name, display_name, tx_type, regex_pattern, ignore_pattern, is_active, rule_version)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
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
