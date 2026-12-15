import type { SqliteExecutor } from '../db/sqlitePort';
import { SCHEMA_VERSION } from '../db/schema';
import { BackupSnapshotV1Schema, type BackupSnapshotV1 } from '../domain/schemas';
import { validateRegexSafety } from '../parser/redosValidator';
import {
  decryptBackupSnapshot,
  encryptBackupSnapshot,
  type CryptoBackend,
} from './cryptoEnvelope';

export interface BackupService {
  exportSnapshot(now?: Date): Promise<BackupSnapshotV1>;
  exportEncrypted(
    passphrase: string,
    now?: Date
  ): Promise<{ readonly blob: Uint8Array; readonly snapshot: BackupSnapshotV1 }>;
  restoreEncrypted(
    blob: Uint8Array,
    passphrase: string,
    now?: Date
  ): Promise<{
    readonly restored: BackupSnapshotV1;
    readonly preRestoreFallback: BackupSnapshotV1;
    readonly preRestoreEncryptedBlob: Uint8Array;
  }>;
}

/** Creates atomic local .frugalcial E2EE export and snapshot-replace restore service. */
export function createBackupService(
  db: SqliteExecutor,
  cryptoBackend?: CryptoBackend
): BackupService {
  async function readSnapshotTx(
    tx: SqliteExecutor,
    now: Date
  ): Promise<BackupSnapshotV1> {
    const dailyBudgets = await tx.getAll<BackupSnapshotV1['daily_budgets'][number]>(
      'SELECT date, base_allocation, carryover_amount, rollover_mode, rollover_resolved FROM daily_budgets ORDER BY date ASC'
    );
    const transactions = await tx.getAll<BackupSnapshotV1['transactions'][number]>(
      'SELECT id, amount, type, source_app, source_package, raw_payload, category, note, confirmed, budget_date, local_hour, created_at_ms FROM transactions ORDER BY created_at_ms ASC'
    );
    const parserRules = await tx.getAll<BackupSnapshotV1['parser_rules'][number]>(
      'SELECT rule_id, package_name, display_name, tx_type, regex_pattern, ignore_pattern, is_active, rule_version FROM parser_rules ORDER BY rule_id ASC'
    );
    const mutedPackages = await tx.getAll<BackupSnapshotV1['muted_packages'][number]>(
      'SELECT package_name, muted_at FROM muted_packages ORDER BY package_name ASC'
    );
    const savingsLedger = await tx.getAll<BackupSnapshotV1['savings_ledger'][number]>(
      'SELECT id, source_date, entry_type, amount, created_at_ms FROM savings_ledger ORDER BY created_at_ms ASC'
    );
    const appSettings = await tx.getAll<BackupSnapshotV1['app_settings'][number]>(
      'SELECT key, value FROM app_settings ORDER BY key ASC'
    );
    const syncMetadata = await tx.getFirst<NonNullable<BackupSnapshotV1['sync_metadata']>>(
      'SELECT id, provider, last_synced_at, remote_file_id, schema_version FROM sync_metadata WHERE id = 1'
    );

    return BackupSnapshotV1Schema.parse({
      format_version: 1,
      schema_version: SCHEMA_VERSION,
      exported_at: now.toISOString(),
      daily_budgets: dailyBudgets,
      transactions,
      parser_rules: parserRules,
      muted_packages: mutedPackages,
      savings_ledger: savingsLedger,
      app_settings: appSettings,
      sync_metadata: syncMetadata,
    });
  }

  return {
    async exportSnapshot(now: Date = new Date()): Promise<BackupSnapshotV1> {
      return db.withTransaction((tx) => readSnapshotTx(tx, now));
    },

    async exportEncrypted(passphrase: string, now: Date = new Date()) {
      const snapshot = await db.withTransaction((tx) => readSnapshotTx(tx, now));
      const blob = await encryptBackupSnapshot(snapshot, passphrase, cryptoBackend);
      return { blob, snapshot };
    },

    async restoreEncrypted(
      blob: Uint8Array,
      passphrase: string,
      now: Date = new Date()
    ) {
      // Decrypt and validate Zod schema, schema_version, and rule ReDoS safety BEFORE mutating local SQLite.
      const snapshot = await decryptBackupSnapshot(blob, passphrase, cryptoBackend);
      if (snapshot.schema_version > SCHEMA_VERSION) {
        throw new Error(
          `Incompatible backup schema_version ${snapshot.schema_version} (app supports <= ${SCHEMA_VERSION})`
        );
      }

      for (const rule of snapshot.parser_rules) {
        const patternCheck = validateRegexSafety(rule.regex_pattern);
        if (!patternCheck.safe) {
          throw new Error(
            `Unsafe regex rejected in backup rule ${rule.rule_id}: ${patternCheck.reason}`
          );
        }
        if (rule.ignore_pattern) {
          const ignoreCheck = validateRegexSafety(rule.ignore_pattern);
          if (!ignoreCheck.safe) {
            throw new Error(
              `Unsafe ignore_pattern rejected in backup rule ${rule.rule_id}: ${ignoreCheck.reason}`
            );
          }
        }
      }

      return db.withTransaction(async (tx) => {
        const preRestoreFallback = await readSnapshotTx(tx, now);
        const preRestoreEncryptedBlob = await encryptBackupSnapshot(
          preRestoreFallback,
          passphrase,
          cryptoBackend
        );

        await tx.run('DELETE FROM transactions');
        await tx.run('DELETE FROM daily_budgets');
        await tx.run('DELETE FROM parser_rules');
        await tx.run('DELETE FROM muted_packages');
        await tx.run('DELETE FROM savings_ledger');
        await tx.run('DELETE FROM app_settings');
        await tx.run('DELETE FROM sync_metadata');

        for (const row of snapshot.daily_budgets) {
          await tx.run(
            `INSERT INTO daily_budgets
               (date, base_allocation, carryover_amount, rollover_mode, rollover_resolved)
             VALUES (?, ?, ?, ?, ?)`,
            [
              row.date,
              row.base_allocation,
              row.carryover_amount,
              row.rollover_mode,
              row.rollover_resolved,
            ]
          );
        }

        for (const row of snapshot.transactions) {
          await tx.run(
            `INSERT INTO transactions
               (id, amount, type, source_app, source_package, raw_payload, category, note, confirmed, budget_date, local_hour, created_at_ms)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              row.id,
              row.amount,
              row.type,
              row.source_app,
              row.source_package,
              row.raw_payload,
              row.category,
              row.note,
              row.confirmed,
              row.budget_date,
              row.local_hour,
              row.created_at_ms,
            ]
          );
        }

        for (const row of snapshot.parser_rules) {
          await tx.run(
            `INSERT INTO parser_rules
               (rule_id, package_name, display_name, tx_type, regex_pattern, ignore_pattern, is_active, rule_version)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              row.rule_id,
              row.package_name,
              row.display_name,
              row.tx_type,
              row.regex_pattern,
              row.ignore_pattern,
              row.is_active,
              row.rule_version,
            ]
          );
        }

        for (const row of snapshot.muted_packages) {
          await tx.run(
            'INSERT INTO muted_packages (package_name, muted_at) VALUES (?, ?)',
            [row.package_name, row.muted_at]
          );
        }

        for (const row of snapshot.savings_ledger) {
          await tx.run(
            `INSERT INTO savings_ledger
               (id, source_date, entry_type, amount, created_at_ms)
             VALUES (?, ?, ?, ?, ?)`,
            [
              row.id,
              row.source_date,
              row.entry_type,
              row.amount,
              row.created_at_ms,
            ]
          );
        }

        for (const row of snapshot.app_settings) {
          await tx.run(
            'INSERT INTO app_settings (key, value) VALUES (?, ?)',
            [row.key, row.value]
          );
        }

        if (snapshot.sync_metadata) {
          await tx.run(
            `INSERT INTO sync_metadata
               (id, provider, last_synced_at, remote_file_id, schema_version)
             VALUES (1, ?, ?, ?, ?)`,
            [
              snapshot.sync_metadata.provider,
              snapshot.sync_metadata.last_synced_at,
              snapshot.sync_metadata.remote_file_id,
              SCHEMA_VERSION,
            ]
          );
        } else {
          await tx.run(
            `INSERT INTO sync_metadata
               (id, provider, last_synced_at, remote_file_id, schema_version)
             VALUES (1, 'local_only', NULL, NULL, ?)`,
            [SCHEMA_VERSION]
          );
        }

        return {
          restored: snapshot,
          preRestoreFallback,
          preRestoreEncryptedBlob,
        };
      });
    },
  };
}
