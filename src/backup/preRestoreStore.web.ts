import { base64ToUint8Array, uint8ArrayToBase64 } from './localFileTransfer';
import type { PreRestoreBackupMeta } from './preRestoreStore';

export type { PreRestoreBackupMeta };

const STORAGE_KEY = 'frugalcial_pre_restore_v1';

interface StoredWebPreRestorePayload {
  readonly filename: string;
  readonly savedAtIso: string;
  readonly byteLength: number;
  readonly base64: string;
}

let webMemoryFallback: {
  readonly meta: PreRestoreBackupMeta;
  readonly blob: Uint8Array;
} | null = null;

/** Persists the latest encrypted FRUGv1 pre-restore snapshot in Web localStorage safely. */
export async function savePreRestoreEncryptedBlob(
  blob: Uint8Array,
  filename: string
): Promise<PreRestoreBackupMeta | null> {
  const savedAtIso = new Date().toISOString();
  const copy = new Uint8Array(blob.byteLength);
  copy.set(blob);
  const meta: PreRestoreBackupMeta = {
    filename,
    savedAtIso,
    byteLength: copy.byteLength,
  };
  webMemoryFallback = { meta, blob: copy };

  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      const payload: StoredWebPreRestorePayload = {
        filename,
        savedAtIso,
        byteLength: copy.byteLength,
        base64: uint8ArrayToBase64(copy),
      };
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // QuotaExceededError or private-mode restriction: memory fallback remains valid for session.
    }
  }

  return meta;
}

/** Loads the latest encrypted FRUGv1 pre-restore snapshot from Web localStorage. */
export async function loadLatestPreRestoreBlob(): Promise<{
  readonly meta: PreRestoreBackupMeta;
  readonly blob: Uint8Array;
} | null> {
  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredWebPreRestorePayload>;
        if (
          typeof parsed.filename === 'string' &&
          typeof parsed.savedAtIso === 'string' &&
          typeof parsed.base64 === 'string'
        ) {
          const bytes = base64ToUint8Array(parsed.base64);
          return {
            meta: {
              filename: parsed.filename,
              savedAtIso: parsed.savedAtIso,
              byteLength:
                typeof parsed.byteLength === 'number'
                  ? parsed.byteLength
                  : bytes.byteLength,
            },
            blob: bytes,
          };
        }
      }
    } catch {
      // Ignore corrupted localStorage entry and return memory fallback.
    }
  }

  return webMemoryFallback;
}
