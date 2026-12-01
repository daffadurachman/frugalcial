import { NativeModules, Platform, Share } from 'react-native';

interface NativeBackupModuleShape {
  exportBackupDocument?: (
    base64Data: string,
    filename: string
  ) => Promise<boolean>;
  pickBackupDocument?: () => Promise<string | null>;
}

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof globalThis.btoa === 'function') {
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i += 1) {
      binary += String.fromCharCode(bytes[i]!);
    }
    return globalThis.btoa(binary);
  }
  let output = '';
  for (let i = 0; i < bytes.byteLength; i += 3) {
    const b0 = bytes[i]!;
    const b1 = i + 1 < bytes.byteLength ? bytes[i + 1]! : 0;
    const b2 = i + 2 < bytes.byteLength ? bytes[i + 2]! : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    output += BASE64_CHARS[(triplet >> 18) & 0x3f];
    output += BASE64_CHARS[(triplet >> 12) & 0x3f];
    output += i + 1 < bytes.byteLength ? BASE64_CHARS[(triplet >> 6) & 0x3f] : '=';
    output += i + 2 < bytes.byteLength ? BASE64_CHARS[triplet & 0x3f] : '=';
  }
  return output;
}

export function base64ToUint8Array(encoded: string): Uint8Array {
  const cleaned = encoded.trim().replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('Base64 backup string is empty');
  }
  if (typeof globalThis.atob === 'function') {
    const binary = globalThis.atob(cleaned);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  const len = cleaned.length;
  const pad = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((len * 3) / 4 - pad);
  let outIdx = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = BASE64_CHARS.indexOf(cleaned[i]!);
    const c1 = BASE64_CHARS.indexOf(cleaned[i + 1]!);
    const c2 = cleaned[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(cleaned[i + 2]!);
    const c3 = cleaned[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(cleaned[i + 3]!);
    const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out[outIdx++] = (triplet >> 16) & 0xff;
    if (cleaned[i + 2] !== '=') out[outIdx++] = (triplet >> 8) & 0xff;
    if (cleaned[i + 3] !== '=') out[outIdx++] = triplet & 0xff;
  }
  return out;
}

/** Saves a .frugalcial E2EE blob via Android Storage Access Framework or system share. */
export async function exportBackupFile(
  blob: Uint8Array,
  filename: string
): Promise<{ readonly saved: boolean; readonly detail: string }> {
  const b64 = uint8ArrayToBase64(blob);
  const nativeMod =
    Platform.OS === 'android'
      ? (NativeModules.FrugalcialNotificationModule as
          | NativeBackupModuleShape
          | undefined)
      : undefined;

  if (nativeMod?.exportBackupDocument) {
    const saved = await nativeMod.exportBackupDocument(b64, filename);
    return {
      saved,
      detail: saved
        ? `File ${filename} disimpan ke penyimpanan perangkat.`
        : 'Ekspor file dibatalkan.',
    };
  }

  try {
    await Share.share({
      title: filename,
      message: b64,
    });
    return {
      saved: true,
      detail: `Snapshot ${filename} (${blob.byteLength} bytes) dibagikan aman.`,
    };
  } catch {
    return {
      saved: false,
      detail: `Snapshot ${filename} (${blob.byteLength} bytes) siap; simpan via Google Drive atau salin manual.`,
    };
  }
}

/** Opens native Android document picker to load a .frugalcial backup blob. */
export async function pickBackupFile(): Promise<Uint8Array | null> {
  const nativeMod =
    Platform.OS === 'android'
      ? (NativeModules.FrugalcialNotificationModule as
          | NativeBackupModuleShape
          | undefined)
      : undefined;

  if (!nativeMod?.pickBackupDocument) {
    return null;
  }

  const b64 = await nativeMod.pickBackupDocument();
  if (!b64) {
    return null;
  }
  return base64ToUint8Array(b64);
}
