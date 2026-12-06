export interface CryptoBackend {
  readonly subtle: SubtleCrypto;
  getRandomValues(array: Uint8Array): Uint8Array;
}

/** Resolves WebCrypto or native react-native-quick-crypto backend for non-web targets. */
export function getDefaultCryptoBackend(): CryptoBackend {
  const globalCrypto = globalThis.crypto;
  if (globalCrypto?.subtle && typeof globalCrypto.getRandomValues === 'function') {
    return {
      subtle: globalCrypto.subtle,
      getRandomValues: (arr) => globalCrypto.getRandomValues(arr),
    };
  }

  try {
    // Native Android/iOS runtime uses react-native-quick-crypto when SubtleCrypto isn't installed globally.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const quickCrypto = require('react-native-quick-crypto') as {
      subtle?: SubtleCrypto;
      getRandomValues?: (arr: Uint8Array) => Uint8Array;
    };
    if (quickCrypto.subtle && quickCrypto.getRandomValues) {
      return {
        subtle: quickCrypto.subtle,
        getRandomValues: quickCrypto.getRandomValues,
      };
    }
  } catch {
    // Fall through to explicit error if crypto backend is unavailable.
  }

  throw new Error('No WebCrypto / react-native-quick-crypto backend available');
}
