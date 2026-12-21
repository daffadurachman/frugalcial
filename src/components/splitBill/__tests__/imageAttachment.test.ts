import { describe, expect, test } from '@jest/globals';
import { MAX_IMAGE_DATA_URL_LENGTH } from '../../../splitBill/schemas';
import {
  MAX_RAW_IMAGE_BYTES,
  validateAndEncodeImageFile,
} from '../imageAttachment';

describe('Split Bill image attachment validation & processing', () => {
  test('rejects invalid MIME types, empty files, oversized raw files, and oversized encoded results', async () => {
    const badMime = await validateAndEncodeImageFile(
      { name: 'doc.pdf', type: 'application/pdf', size: 1024 },
      async () => 'data:application/pdf;base64,AAA'
    );
    expect(badMime.ok).toBe(false);
    expect(badMime.error).toContain('Format file tidak didukung');

    const empty = await validateAndEncodeImageFile(
      { name: 'empty.jpg', type: 'image/jpeg', size: 0 },
      async () => ''
    );
    expect(empty.ok).toBe(false);

    const tooBig = await validateAndEncodeImageFile(
      { name: 'huge.png', type: 'image/png', size: MAX_RAW_IMAGE_BYTES + 1 },
      async () => 'data:image/png;base64,AAA'
    );
    expect(tooBig.ok).toBe(false);
    expect(tooBig.error).toContain('10 MB');

    const tooLargeEncoded = await validateAndEncodeImageFile(
      { name: 'big.jpg', type: 'image/jpeg', size: 500_000 },
      async () => `data:image/jpeg;base64,${'A'.repeat(MAX_IMAGE_DATA_URL_LENGTH + 10)}`
    );
    expect(tooLargeEncoded.ok).toBe(false);
    expect(tooLargeEncoded.error).toContain('batas penyimpanan');
  });

  test('accepts valid image and applies compression when above threshold', async () => {
    const small = await validateAndEncodeImageFile(
      { name: 'struk.png', type: 'image/png', size: 20_000 },
      async () => 'data:image/png;base64,iVBORw0KGgo='
    );
    expect(small).toEqual({
      ok: true,
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });

    const largeRaw = `data:image/jpeg;base64,${'A'.repeat(400_000)}`;
    const compressed = await validateAndEncodeImageFile(
      { name: 'camera.jpg', type: 'image/jpeg', size: 600_000 },
      async () => largeRaw,
      async () => 'data:image/jpeg;base64,COMPRESSED'
    );
    expect(compressed).toEqual({
      ok: true,
      dataUrl: 'data:image/jpeg;base64,COMPRESSED',
    });
  });
});
