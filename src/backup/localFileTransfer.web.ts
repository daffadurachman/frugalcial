/** Web-specific .frugalcial binary file download and picker implementation. */
export async function exportBackupFile(
  blob: Uint8Array,
  filename: string
): Promise<{ readonly saved: boolean; readonly detail: string }> {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof Blob === 'undefined'
  ) {
    return {
      saved: false,
      detail: `Snapshot ${filename} (${blob.byteLength} bytes) siap di memori.`,
    };
  }

  const copy = new Uint8Array(blob.byteLength);
  copy.set(blob);
  const fileBlob = new Blob([copy], { type: 'application/octet-stream' });
  const objectUrl = URL.createObjectURL(fileBlob);

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

  return {
    saved: true,
    detail: `File ${filename} (${blob.byteLength} bytes) diunduh.`,
  };
}

/** Opens browser file picker for selecting a .frugalcial binary backup blob. */
export function pickBackupFile(): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.frugalcial,application/octet-stream';
    input.style.display = 'none';

    const cleanup = () => {
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    input.addEventListener('change', async () => {
      try {
        const file = input.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        const buffer = await file.arrayBuffer();
        resolve(new Uint8Array(buffer));
      } catch {
        resolve(null);
      } finally {
        cleanup();
      }
    });

    input.addEventListener('cancel', () => {
      cleanup();
      resolve(null);
    });

    document.body.appendChild(input);
    input.click();
  });
}
