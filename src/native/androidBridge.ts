import { NativeModules, Platform } from 'react-native';

interface NativeNotificationModuleShape {
  isNotificationAccessEnabled?: () => Promise<boolean>;
  isListenerConnected?: () => Promise<boolean>;
  isIgnoringBatteryOptimizations?: () => Promise<boolean>;
  requestRebindListener?: () => Promise<boolean>;
  openAppDetailsRestrictedSettings?: () => Promise<void>;
  openNotificationAccessSettings?: () => Promise<void>;
  openBatteryOptimizationSettings?: () => Promise<void>;
}

export interface AndroidBridge {
  readonly isSupported: boolean;
  isAccessEnabled: boolean;
  isListenerConnected: boolean;
  isIgnoringBatteryOptimizations: boolean;
  openAppDetailsRestrictedSettings(): Promise<void>;
  openNotificationAccessSettings(): Promise<void>;
  openBatteryOptimizationSettings(): Promise<void>;
  requestRebindListener(): Promise<boolean>;
}

function getNativeModule(): NativeNotificationModuleShape | null {
  if (Platform.OS !== 'android') return null;
  const mod = NativeModules.FrugalcialNotificationModule as
    | NativeNotificationModuleShape
    | undefined;
  return mod ?? null;
}

/** Reads current Android notification listener permissions and OEM health safely. */
export async function loadAndroidBridgeState(): Promise<AndroidBridge> {
  const nativeMod = getNativeModule();
  if (!nativeMod) {
    return {
      isSupported: Platform.OS === 'android',
      isAccessEnabled: false,
      isListenerConnected: false,
      isIgnoringBatteryOptimizations: true,
      async openAppDetailsRestrictedSettings() {},
      async openNotificationAccessSettings() {},
      async openBatteryOptimizationSettings() {},
      async requestRebindListener() {
        return false;
      },
    };
  }

  const [isAccessEnabled, isListenerConnected, isIgnoringBatteryOptimizations] =
    await Promise.all([
      nativeMod.isNotificationAccessEnabled?.() ?? Promise.resolve(false),
      nativeMod.isListenerConnected?.() ?? Promise.resolve(false),
      nativeMod.isIgnoringBatteryOptimizations?.() ?? Promise.resolve(true),
    ]);

  return {
    isSupported: true,
    isAccessEnabled,
    isListenerConnected,
    isIgnoringBatteryOptimizations,
    async openAppDetailsRestrictedSettings() {
      await nativeMod.openAppDetailsRestrictedSettings?.();
    },
    async openNotificationAccessSettings() {
      await nativeMod.openNotificationAccessSettings?.();
    },
    async openBatteryOptimizationSettings() {
      await nativeMod.openBatteryOptimizationSettings?.();
    },
    async requestRebindListener() {
      return (await nativeMod.requestRebindListener?.()) ?? false;
    },
  };
}
