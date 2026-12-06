import type { SqliteExecutor } from '../db/sqlitePort';
import { RemoteRuleManifestSchema } from '../domain/schemas';
import {
  getDefaultCryptoBackend,
  type CryptoBackend,
} from '../backup/cryptoBackend';
import type { FetchLike } from '../backup/driveClient';
import { validateRegexSafety } from './redosValidator';

export type RuleSyncResult =
  | { readonly status: 'not_modified'; readonly etag: string | null }
  | {
      readonly status: 'updated';
      readonly count: number;
      readonly etag: string | null;
      readonly updatedAt: string;
    };

async function computeSha256Hex(
  text: string,
  backend: CryptoBackend
): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await backend.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Downloads, Zod-validates, SHA-256/ReDoS-checks, and upserts public bank parser rules. */
export async function syncRulesFromRemote(
  fetchFn: FetchLike,
  db: SqliteExecutor,
  manifestUrl: string,
  etag: string | null = null,
  cryptoBackend?: CryptoBackend
): Promise<RuleSyncResult> {
  const headers: Record<string, string> = {};
  if (etag) {
    headers['If-None-Match'] = etag;
  }

  const res = await fetchFn(manifestUrl, { method: 'GET', headers });
  if (res.status === 304) {
    return { status: 'not_modified', etag };
  }
  if (!res.ok) {
    throw new Error(`Rule sync failed with HTTP ${res.status}`);
  }

  const rawJson: unknown = await res.json();
  const manifest = RemoteRuleManifestSchema.parse(rawJson);

  if (manifest.sha256) {
    const backend = cryptoBackend ?? getDefaultCryptoBackend();
    const digest = await computeSha256Hex(
      JSON.stringify(manifest.rules),
      backend
    );
    if (digest !== manifest.sha256.toLowerCase()) {
      throw new Error('Rule manifest sha256 digest mismatch');
    }
  }

  for (const rule of manifest.rules) {
    const patternCheck = validateRegexSafety(rule.regex_pattern);
    if (!patternCheck.safe) {
      throw new Error(
        `Unsafe regex rejected in rule ${rule.rule_id}: ${patternCheck.reason}`
      );
    }
    if (rule.ignore_pattern) {
      const ignoreCheck = validateRegexSafety(rule.ignore_pattern);
      if (!ignoreCheck.safe) {
        throw new Error(
          `Unsafe ignore_pattern rejected in rule ${rule.rule_id}: ${ignoreCheck.reason}`
        );
      }
    }
  }

  await db.withTransaction(async (tx) => {
    for (const rule of manifest.rules) {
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
           rule_version = excluded.rule_version`,
        [
          rule.rule_id,
          rule.package_name,
          rule.display_name,
          rule.tx_type,
          rule.regex_pattern,
          rule.ignore_pattern ?? null,
          rule.rule_version,
        ]
      );
    }
  });

  return {
    status: 'updated',
    count: manifest.rules.length,
    etag: res.headers.get('ETag') ?? etag,
    updatedAt: manifest.updated_at,
  };
}
