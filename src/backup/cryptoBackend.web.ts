export interface CryptoBackend {
  readonly subtle: SubtleCrypto;
  getRandomValues(array: Uint8Array): Uint8Array;
}

/** Web-only CryptoBackend using browser WebCrypto without bundling native Nitro/QuickCrypto. */
export function getDefaultCryptoBackend(): CryptoBackend {
  const globalCrypto = globalThis.crypto;
  if (globalCrypto?.subtle && typeof globalCrypto.getRandomValues === 'function') {
    return {
      subtle: globalCrypto.subtle,
      getRandomValues: (arr) => globalCrypto.getRandomValues(arr),
    };
  }

  throw new Error(
    'WebCrypto SubtleCrypto requires a secure context (HTTPS or localhost)'
  );
}
