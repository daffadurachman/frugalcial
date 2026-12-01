import { BackupSnapshotV1Schema, type BackupSnapshotV1 } from '../domain/schemas';
import {
  getDefaultCryptoBackend,
  type CryptoBackend,
} from './cryptoBackend';

export { getDefaultCryptoBackend, type CryptoBackend };

export const PBKDF2_ITERATIONS = 210_000;
const MAGIC_BYTES = [0x46, 0x52, 0x55, 0x47] as const; // 'FRUG'
const ENVELOPE_VERSION = 1;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const HEADER_BYTES = MAGIC_BYTES.length + 1 + SALT_BYTES + IV_BYTES;

export class DecryptionError extends Error {
  constructor(message = 'Incorrect passphrase or corrupted backup envelope') {
    super(message);
    this.name = 'DecryptionError';
  }
}

function toExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function deriveAesGcmKey(
  passphrase: string,
  salt: Uint8Array,
  usage: KeyUsage[],
  backend: CryptoBackend
): Promise<CryptoKey> {
  const trimmed = passphrase;
  if (!trimmed) {
    throw new DecryptionError('Backup passphrase cannot be empty');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await backend.subtle.importKey(
    'raw',
    toExactArrayBuffer(encoder.encode(trimmed)),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return backend.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toExactArrayBuffer(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usage
  );
}

/** Encrypts canonical JSON v1 snapshot into a cross-platform .frugalcial binary blob. */
export async function encryptBackupSnapshot(
  snapshot: BackupSnapshotV1,
  passphrase: string,
  backend: CryptoBackend = getDefaultCryptoBackend()
): Promise<Uint8Array> {
  const salt = backend.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = backend.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveAesGcmKey(passphrase, salt, ['encrypt'], backend);

  const jsonBytes = new TextEncoder().encode(JSON.stringify(snapshot));
  const cipherBuffer = await backend.subtle.encrypt(
    { name: 'AES-GCM', iv: toExactArrayBuffer(iv), tagLength: 128 },
    key,
    toExactArrayBuffer(jsonBytes)
  );
  const cipherBytes = new Uint8Array(cipherBuffer);

  const output = new Uint8Array(HEADER_BYTES + cipherBytes.byteLength);
  output.set(MAGIC_BYTES, 0);
  output[4] = ENVELOPE_VERSION;
  output.set(salt, 5);
  output.set(iv, 5 + SALT_BYTES);
  output.set(cipherBytes, HEADER_BYTES);
  return output;
}

/** Decrypts and validates a .frugalcial binary envelope into BackupSnapshotV1. */
export async function decryptBackupSnapshot(
  blob: Uint8Array,
  passphrase: string,
  backend: CryptoBackend = getDefaultCryptoBackend()
): Promise<BackupSnapshotV1> {
  if (blob.byteLength <= HEADER_BYTES + 16) {
    throw new DecryptionError('Backup file is truncated or invalid');
  }

  for (let i = 0; i < MAGIC_BYTES.length; i += 1) {
    if (blob[i] !== MAGIC_BYTES[i]) {
      throw new DecryptionError('Invalid .frugalcial file signature');
    }
  }

  if (blob[4] !== ENVELOPE_VERSION) {
    throw new DecryptionError(`Unsupported backup envelope version: ${blob[4]}`);
  }

  const salt = blob.slice(5, 5 + SALT_BYTES);
  const iv = blob.slice(5 + SALT_BYTES, HEADER_BYTES);
  const cipherBytes = blob.slice(HEADER_BYTES);
  const key = await deriveAesGcmKey(passphrase, salt, ['decrypt'], backend);

  let plaintextBuffer: ArrayBuffer;
  try {
    plaintextBuffer = await backend.subtle.decrypt(
      { name: 'AES-GCM', iv: toExactArrayBuffer(iv), tagLength: 128 },
      key,
      toExactArrayBuffer(cipherBytes)
    );
  } catch {
    throw new DecryptionError();
  }

  const decodedText = new TextDecoder().decode(new Uint8Array(plaintextBuffer));
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(decodedText);
  } catch {
    throw new Error('Decrypted backup payload is not valid JSON');
  }

  return BackupSnapshotV1Schema.parse(parsedJson);
}
