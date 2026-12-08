import { NativeModules, Platform } from 'react-native';
import { base64ToUint8Array, uint8ArrayToBase64 } from './localFileTransfer';

export interface PreRestoreBackupMeta {
  readonly filename: string;
  readonly savedAtIso: string;
  readonly byteLength: number;
}

interface NativePreRestoreModuleShape {
  savePreRestoreBackup?: (
    base64Data: string,
    filename: string
  ) => Promise<{
    readonly filename: string;
    readonly savedAtIso: string;
    readonly byteLength: number;
  } | null>;
  readLatestPreRestoreBackup?: () => Promise<{
    readonly filename: string;
    readonly savedAtIso: string;
    readonly byteLength?: number;
    readonly base64: string;
  } | null>;
}

let memoryFallback: {
  readonly meta: PreRestoreBackupMeta;
  readonly blob: Uint8Array;
} | null = null;

/** Persists an encrypted FRUGv1 pre-restore snapshot into private Android filesDir (with safe memory fallback). */
export async function savePreRestoreEncryptedBlob(
  blob: Uint8Array,
  filename: string
): Promise<PreRestoreBackupMeta | null> {
  const b64 = uint8ArrayToBase64(blob);
  const savedAtIso = new Date().toISOString();
  const nativeMod =
    Platform.OS === 'android'
      ? (NativeModules.FrugalcialNotificationModule as
          | NativePreRestoreModuleShape
          | undefined)
      : undefined;

  if (nativeMod?.savePreRestoreBackup) {
    try {
      const res = await nativeMod.savePreRestoreBackup(b64, filename);
      if (res) {
        return {
          filename: res.filename,
          savedAtIso: res.savedAtIso,
          byteLength: res.byteLength,
        };
      }
    } catch {
      // Fall through to in-memory fallback so restore is never blocked.
    }
  }

  const copy = new Uint8Array(blob.byteLength);
  copy.set(blob);
  const meta: PreRestoreBackupMeta = {
    filename,
    savedAtIso,
    byteLength: copy.byteLength,
  };
  memoryFallback = { meta, blob: copy };
  return meta;
}

/** Loads the most recent encrypted FRUGv1 pre-restore snapshot from private Android storage. */
export async function loadLatestPreRestoreBlob(): Promise<{
  readonly meta: PreRestoreBackupMeta;
  readonly blob: Uint8Array;
} | null> {
  const nativeMod =
    Platform.OS === 'android'
      ? (NativeModules.FrugalcialNotificationModule as
          | NativePreRestoreModuleShape
          | undefined)
      : undefined;

  if (nativeMod?.readLatestPreRestoreBackup) {
    try {
      const res = await nativeMod.readLatestPreRestoreBackup();
      if (res?.base64) {
        const bytes = base64ToUint8Array(res.base64);
        return {
          meta: {
            filename: res.filename,
            savedAtIso: res.savedAtIso,
            byteLength: res.byteLength ?? bytes.byteLength,
          },
          blob: bytes,
        };
      }
    } catch {
      // Fall back to in-memory copy if available.
    }
  }

  return memoryFallback;
}
