import { Platform } from 'react-native';
import { MAX_IMAGE_DATA_URL_LENGTH } from '../../splitBill/schemas';

export const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION_PX = 1280;
const JPEG_QUALITY = 0.8;

export interface ImagePickResult {
  readonly ok: boolean;
  readonly cancelled?: boolean;
  readonly dataUrl?: string;
  readonly error?: string;
}

export interface FileLike {
  readonly name: string;
  readonly type: string;
  readonly size: number;
}

/** Validates an image file's MIME type, raw byte size, and final encoded data URL budget. */
export async function validateAndEncodeImageFile(
  file: FileLike,
  readDataUrl: (f: FileLike) => Promise<string>,
  compressDataUrl?: (dataUrl: string) => Promise<string>
): Promise<ImagePickResult> {
  if (!file.type || !file.type.toLowerCase().startsWith('image/')) {
    return {
      ok: false,
      error: 'Format file tidak didukung. Pilih file gambar (JPG, PNG, WebP).',
    };
  }
  if (file.size <= 0) {
    return {
      ok: false,
      error: 'File gambar kosong atau tidak dapat dibaca.',
    };
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    return {
      ok: false,
      error: 'Ukuran gambar terlalu besar. Pilih gambar maksimal 10 MB.',
    };
  }

  let dataUrl: string;
  try {
    dataUrl = await readDataUrl(file);
  } catch {
    return {
      ok: false,
      error: 'Gagal membaca file gambar. Coba pilih ulang gambar lain.',
    };
  }

  if (!dataUrl.startsWith('data:image/')) {
    return {
      ok: false,
      error: 'Data file bukan gambar yang valid.',
    };
  }

  if (compressDataUrl && dataUrl.length > 350_000) {
    try {
      const compressed = await compressDataUrl(dataUrl);
      if (compressed.startsWith('data:image/') && compressed.length < dataUrl.length) {
        dataUrl = compressed;
      }
    } catch {
      // Keep original dataUrl if canvas compression is unsupported for this format.
    }
  }

  if (dataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
    return {
      ok: false,
      error:
        'Ukuran gambar setelah diproses masih melebihi batas penyimpanan. Gunakan gambar yang lebih kecil.',
    };
  }

  return { ok: true, dataUrl };
}

function readBlobAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Invalid reader result'));
      }
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(file);
  });
}

function compressImageDataUrlInBrowser(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      reject(new Error('Canvas unavailable'));
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const longest = Math.max(img.width, img.height);
        const scale =
          longest > MAX_DIMENSION_PX ? MAX_DIMENSION_PX / longest : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', JPEG_QUALITY));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Image decode error'));
    img.src = dataUrl;
  });
}

/**
 * Opens a browser file input for either camera capture (`capture = true`)
 * or gallery selection (`capture = false`) and returns a validated data URL.
 */
export function pickTransactionImage(options: {
  readonly capture: boolean;
}): Promise<ImagePickResult> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return Promise.resolve({
      ok: false,
      error: options.capture
        ? 'Akses kamera langsung belum tersedia di perangkat ini.'
        : 'Pemilih galeri belum tersedia di perangkat ini.',
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (options.capture) {
      input.setAttribute('capture', 'environment');
    }
    input.style.display = 'none';

    const cleanup = () => {
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    input.onchange = async () => {
      if (settled) return;
      settled = true;
      const file = input.files?.[0];
      cleanup();
      if (!file) {
        resolve({ ok: false, cancelled: true });
        return;
      }
      const result = await validateAndEncodeImageFile(
        file,
        (f) => readBlobAsDataUrl(f as unknown as Blob),
        compressImageDataUrlInBrowser
      );
      resolve(result);
    };

    input.oncancel = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ ok: false, cancelled: true });
    };

    try {
      document.body?.appendChild(input);
      input.click();
    } catch {
      if (!settled) {
        settled = true;
        cleanup();
        resolve({
          ok: false,
          error: options.capture
            ? 'Kamera tidak didukung atau akses diblokir browser.'
            : 'Tidak dapat membuka pemilih gambar di browser ini.',
        });
      }
    }
  });
}
