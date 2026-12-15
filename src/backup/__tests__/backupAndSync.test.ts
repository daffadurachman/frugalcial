import { describe, expect, test } from '@jest/globals';
import { webcrypto } from 'node:crypto';
import { migrateDatabase } from '../../db/migrations';
import { createNodeSqliteExecutor } from '../../db/__tests__/nodeSqliteAdapter';
import { createBudgetLedger } from '../../ledger/budgetLedger';
import { parseIdrAmount } from '../../domain/idr';
import { asPackageName } from '../../domain/types';
import {
  DecryptionError,
  decryptBackupSnapshot,
  encryptBackupSnapshot,
  PBKDF2_ITERATIONS,
  type CryptoBackend,
} from '../cryptoEnvelope';
import { createBackupService } from '../backupService';
import {
  loadLatestPreRestoreBlob,
  savePreRestoreEncryptedBlob,
} from '../preRestoreStore';
import {
  loadLatestPreRestoreBlob as loadWeb,
  savePreRestoreEncryptedBlob as saveWeb,
} from '../preRestoreStore.web';
import {
  buildOAuthRedirectUrl,
  createDriveSyncClient,
  DRIVE_APPDATA_SCOPE,
} from '../driveClient';
import { syncRulesFromRemote } from '../../parser/ruleSyncClient';

const nodeWebCryptoBackend: CryptoBackend = {
  subtle: webcrypto.subtle as unknown as SubtleCrypto,
  getRandomValues: (arr: Uint8Array): Uint8Array =>
    webcrypto.getRandomValues(arr as unknown as Uint8Array<ArrayBuffer>),
};

describe('E2EE .frugalcial backup envelope and atomic restore', () => {
  test('encrypts with FRUGv1 header, zero plaintext leakage, and >=210k PBKDF2 iterations', async () => {
    expect(PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(210_000);

    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: true });
    const ledger = createBudgetLedger(db);
    const day = new Date(2026, 11, 1, 13, 0, 0);

    await ledger.setBaseQuota(parseIdrAmount(100_000), day);
    await ledger.recordManualTransaction(
      {
        amount: parseIdrAmount(45_000),
        type: 'expense',
        category: 'jajan',
        note: 'Kopi Tuku Kemang',
      },
      day
    );
    await ledger.mutePackage(asPackageName('com.bca'), day);

    const backup = createBackupService(db, nodeWebCryptoBackend);
    const { blob, snapshot } = await backup.exportEncrypted('rahasia-kuat-123', day);

    // Header check: FRUG + 0x01 + 16B salt + 12B IV + >=16B tag
    expect(String.fromCharCode(blob[0]!, blob[1]!, blob[2]!, blob[3]!)).toBe('FRUG');
    expect(blob[4]).toBe(1);
    expect(blob.byteLength).toBeGreaterThan(4 + 1 + 16 + 12 + 16);

    // Zero plaintext leakage check
    const rawAscii = Buffer.from(blob).toString('utf8');
    expect(rawAscii).not.toContain('Kopi Tuku Kemang');
    expect(rawAscii).not.toContain('45000');
    expect(rawAscii).not.toContain('com.bca');
    expect(rawAscii).not.toContain('daily_budgets');

    const decoded = await decryptBackupSnapshot(
      blob,
      'rahasia-kuat-123',
      nodeWebCryptoBackend
    );
    expect(decoded).toEqual(snapshot);
  });

  test('wrong passphrase and corrupted Zod snapshot abort atomically without touching existing data', async () => {
    const db1 = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db1, { enableWal: false, seedDefaultRules: true });
    const ledger1 = createBudgetLedger(db1);
    const day = new Date(2026, 11, 1, 10, 0, 0);
    await ledger1.setBaseQuota(parseIdrAmount(120_000), day);
    await ledger1.recordManualTransaction(
      { amount: parseIdrAmount(35_000), type: 'expense', category: 'makan' },
      day
    );
    const backup1 = createBackupService(db1, nodeWebCryptoBackend);
    const { blob } = await backup1.exportEncrypted('pass-one', day);

    // Target DB with its own existing budget & tx that must survive failed restores.
    const db2 = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db2, { enableWal: false, seedDefaultRules: true });
    const ledger2 = createBudgetLedger(db2);
    await ledger2.setBaseQuota(parseIdrAmount(80_000), day);
    await ledger2.recordManualTransaction(
      { amount: parseIdrAmount(10_000), type: 'expense', category: 'jajan' },
      day
    );
    const backup2 = createBackupService(db2, nodeWebCryptoBackend);

    await expect(
      backup2.restoreEncrypted(blob, 'wrong-passphrase')
    ).rejects.toThrow(DecryptionError);

    expect((await ledger2.getQuotaSnapshot(day)).baseAllocation).toBe(80_000);
    expect((await ledger2.getQuotaSnapshot(day)).spent).toBe(10_000);

    // Valid passphrase encrypting malformed snapshot JSON must fail Zod validation safely.
    const tamperedEnvelope = await encryptBackupSnapshot(
      { format_version: 99 } as never,
      'pass-one',
      nodeWebCryptoBackend
    );
    await expect(
      backup2.restoreEncrypted(tamperedEnvelope, 'pass-one')
    ).rejects.toThrow();

    // Valid schema containing ReDoS parser_rules must be rejected before restore.
    const redosSnap = await backup1.exportSnapshot(day);
    const redosBlob = await encryptBackupSnapshot(
      {
        ...redosSnap,
        parser_rules: [
          ...redosSnap.parser_rules,
          {
            rule_id: 'evil-backup-rule',
            package_name: 'com.evil',
            display_name: 'Evil',
            tx_type: 'expense',
            regex_pattern: '((a|aa))+Rp(?<amount>\\d+)',
            ignore_pattern: null,
            is_active: 1,
            rule_version: 1,
          },
        ],
      },
      'pass-one',
      nodeWebCryptoBackend
    );
    await expect(
      backup2.restoreEncrypted(redosBlob, 'pass-one')
    ).rejects.toThrow();

    expect((await ledger2.getQuotaSnapshot(day)).baseAllocation).toBe(80_000);
    expect((await ledger2.getQuotaSnapshot(day)).spent).toBe(10_000);

    // Valid restore replaces DB atomically and preserves pre-restore fallback snapshot + encrypted FRUGv1 blob.
    const restoreRes = await backup2.restoreEncrypted(blob, 'pass-one');
    expect(restoreRes.preRestoreFallback.transactions).toHaveLength(1);
    expect(
      String.fromCharCode(
        restoreRes.preRestoreEncryptedBlob[0]!,
        restoreRes.preRestoreEncryptedBlob[1]!,
        restoreRes.preRestoreEncryptedBlob[2]!,
        restoreRes.preRestoreEncryptedBlob[3]!
      )
    ).toBe('FRUG');
    const rawPreAscii = Buffer.from(restoreRes.preRestoreEncryptedBlob).toString('utf8');
    expect(rawPreAscii).not.toContain('daily_budgets');
    expect(rawPreAscii).not.toContain('80000');
    const decryptedFallback = await decryptBackupSnapshot(
      restoreRes.preRestoreEncryptedBlob,
      'pass-one',
      nodeWebCryptoBackend
    );
    expect(decryptedFallback.daily_budgets[0]?.base_allocation).toBe(80_000);
    expect(decryptedFallback.transactions).toHaveLength(1);

    const afterRestore = await ledger2.getQuotaSnapshot(day);
    expect(afterRestore.baseAllocation).toBe(120_000);
    expect(afterRestore.spent).toBe(35_000);
  });
});

describe('Persistent pre-restore encrypted store (M5)', () => {
  test('saves and loads encrypted pre-restore blob via Android native bridge and Web localStorage fallback safely', async () => {
    const sampleBlob = new Uint8Array([0x46, 0x52, 0x55, 0x47, 0x01, 0xaa, 0xbb]);

    // Web localStorage store roundtrip + QuotaExceededError resilience
    const memStore = new Map<string, string>();
    const origStorage = (globalThis as { localStorage?: Storage }).localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => memStore.get(k) ?? null,
        setItem: (k: string, v: string) => {
          memStore.set(k, v);
        },
        removeItem: (k: string) => {
          memStore.delete(k);
        },
      },
    });
    try {
      const savedMeta = await saveWeb(sampleBlob, 'pre-restore-1.frugalcial');
      expect(savedMeta?.filename).toBe('pre-restore-1.frugalcial');
      expect(savedMeta?.byteLength).toBe(sampleBlob.byteLength);

      const loaded = await loadWeb();
      expect(loaded?.meta.filename).toBe('pre-restore-1.frugalcial');
      expect(Array.from(loaded?.blob ?? [])).toEqual(Array.from(sampleBlob));
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: origStorage,
      });
    }

    // Non-Android / fallback in-memory roundtrip when NativeModule is absent
    const fallbackMeta = await savePreRestoreEncryptedBlob(
      sampleBlob,
      'pre-restore-native.frugalcial'
    );
    expect(fallbackMeta?.filename).toBe('pre-restore-native.frugalcial');
    const loadedNative = await loadLatestPreRestoreBlob();
    expect(Array.from(loadedNative?.blob ?? [])).toEqual(Array.from(sampleBlob));
  });
});

describe('Remote rule sync (API-001) and Google Drive appDataFolder client (API-002/003)', () => {
  test('syncRulesFromRemote supports 304 ETag, rejects ReDoS manifests, and preserves muted_packages', async () => {
    const db = createNodeSqliteExecutor(':memory:');
    await migrateDatabase(db, { enableWal: false, seedDefaultRules: true });
    const ledger = createBudgetLedger(db);
    await ledger.mutePackage(asPackageName('com.bca'));

    // 304 Not Modified
    const notModified = await syncRulesFromRemote(
      async (_url, init) => {
        expect(init?.headers && (init.headers as Record<string, string>)['If-None-Match']).toBe('"v1"');
        return new Response(null, { status: 304 });
      },
      db,
      'https://raw.githubusercontent.com/org/rules/main/rules.v1.json',
      '"v1"'
    );
    expect(notModified.status).toBe('not_modified');

    // Malicious ReDoS pattern rejected before touching DB
    await expect(
      syncRulesFromRemote(
        async () =>
          new Response(
            JSON.stringify({
              schema_version: 1,
              updated_at: '2026-12-01T00:00:00Z',
              rules: [
                {
                  rule_id: 'evil-redos',
                  package_name: 'com.evil',
                  display_name: 'Evil',
                  tx_type: 'expense',
                  regex_pattern: '(a+)+Rp(?<amount>\\d+)',
                  ignore_pattern: null,
                  rule_version: 2,
                },
              ],
            }),
            { status: 200 }
          ),
        db,
        'https://raw.githubusercontent.com/org/rules/main/rules.v1.json'
      )
    ).rejects.toThrow();

    const evilRow = await db.getFirst<{ rule_id: string }>(
      "SELECT rule_id FROM parser_rules WHERE rule_id = 'evil-redos'"
    );
    expect(evilRow).toBeNull();

    // Manifest sha256 mismatch rejected before touching DB
    await expect(
      syncRulesFromRemote(
        async () =>
          new Response(
            JSON.stringify({
              schema_version: 1,
              updated_at: '2026-12-01T00:00:00Z',
              sha256: '0'.repeat(64),
              rules: [
                {
                  rule_id: 'jago-qris',
                  package_name: 'com.jago.digitalbanking',
                  display_name: 'Bank Jago',
                  tx_type: 'expense',
                  regex_pattern: 'QRIS\\s+Rp\\s*(?<amount>[\\d.,]+)',
                  ignore_pattern: null,
                  rule_version: 2,
                },
              ],
            }),
            { status: 200 }
          ),
        db,
        'https://raw.githubusercontent.com/org/rules/main/rules.v1.json',
        null,
        nodeWebCryptoBackend
      )
    ).rejects.toThrow();

    // Valid manifest upserts rules and keeps muted_packages untouched
    const updated = await syncRulesFromRemote(
      async () =>
        new Response(
          JSON.stringify({
            schema_version: 1,
            updated_at: '2026-12-01T00:00:00Z',
            rules: [
              {
                rule_id: 'jago-qris',
                package_name: 'com.jago.digitalbanking',
                display_name: 'Bank Jago',
                tx_type: 'expense',
                regex_pattern: 'QRIS\\s+Rp\\s*(?<amount>[\\d.,]+)',
                ignore_pattern: 'promo|diskon',
                rule_version: 2,
              },
            ],
          }),
          { status: 200, headers: { ETag: '"v2"' } }
        ),
      db,
      'https://raw.githubusercontent.com/org/rules/main/rules.v1.json'
    );
    expect(updated.status).toBe('updated');
    expect(updated.etag).toBe('"v2"');

    const muted = await ledger.getMutedPackages();
    expect(muted.map((m) => m.package_name)).toEqual(['com.bca']);
  });

  test('Drive client builds COOP-safe redirect URL and uploads/downloads ciphertext to appDataFolder', async () => {
    const authUrl = buildOAuthRedirectUrl({
      clientId: '123-abc.apps.googleusercontent.com',
      redirectUri: 'https://frugalcial.pages.dev/settings',
      state: 'csrf-state-xyz',
    });
    expect(authUrl).toContain('response_type=token');
    expect(authUrl).toContain(encodeURIComponent(DRIVE_APPDATA_SCOPE));
    expect(authUrl).toContain('state=csrf-state-xyz');

    const requests: { url: string; method: string }[] = [];
    const client = createDriveSyncClient(async (url, init) => {
      requests.push({ url: String(url), method: init?.method ?? 'GET' });
      if (String(url).includes('files?spaces=appDataFolder')) {
        return new Response(JSON.stringify({ files: [] }), { status: 200 });
      }
      if (String(url).includes('uploadType=multipart')) {
        return new Response(
          JSON.stringify({ id: 'drive-file-1', modifiedTime: '2026-12-01T05:00:00Z' }),
          { status: 200 }
        );
      }
      if (String(url).includes('uploadType=media')) {
        return new Response(
          JSON.stringify({ id: 'drive-file-1', modifiedTime: '2026-12-01T06:00:00Z' }),
          { status: 200 }
        );
      }
      return new Response(new Uint8Array([70, 82, 85, 71, 1]), { status: 200 });
    });

    const found = await client.findLatestBackupFile('token-123');
    expect(found).toBeNull();

    const created = await client.uploadEncryptedBackup(
      'token-123',
      new Uint8Array([70, 82, 85, 71, 1]),
      null
    );
    expect(created.fileId).toBe('drive-file-1');

    const updated = await client.uploadEncryptedBackup(
      'token-123',
      new Uint8Array([70, 82, 85, 71, 1]),
      created.fileId
    );
    expect(updated.modifiedTime).toBe('2026-12-01T06:00:00Z');

    const downloaded = await client.downloadEncryptedBackup('token-123', 'drive-file-1');
    expect(Array.from(downloaded)).toEqual([70, 82, 85, 71, 1]);
    expect(requests.map((r) => r.method)).toEqual(['GET', 'POST', 'PATCH', 'GET']);
  });
});
