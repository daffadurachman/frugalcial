import { NativeModules, Platform } from 'react-native';
import type { AlertThreshold } from '../domain/types';

export const MIN_PRE_PEAK_REMINDER_DAYS = 5;

interface NativeNotificationModuleShape {
  isNotificationAccessEnabled?: () => Promise<boolean>;
  isListenerConnected?: () => Promise<boolean>;
  isIgnoringBatteryOptimizations?: () => Promise<boolean>;
  requestRebindListener?: () => Promise<boolean>;
  openAppDetailsRestrictedSettings?: () => Promise<void>;
  openNotificationAccessSettings?: () => Promise<void>;
  openBatteryOptimizationSettings?: () => Promise<void>;
  schedulePrePeakReminder?: (peakHour: number) => Promise<boolean>;
  cancelPrePeakReminder?: () => Promise<boolean>;
  postQuotaThresholdAlert?: (
    alertType: AlertThreshold,
    remainingAmount: number
  ) => Promise<boolean>;
  refreshPocketWidget?: () => Promise<boolean>;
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

/** Synchronizes Android pre-peak AlarmManager schedule, enforcing >= 5 distinct expense days. */
export async function syncPrePeakReminderNative(
  enabled: boolean,
  peakHour: number | null,
  distinctExpenseDays: number
): Promise<void> {
  const nativeMod = getNativeModule();
  if (!nativeMod) return;
  try {
    if (
      enabled &&
      peakHour !== null &&
      distinctExpenseDays >= MIN_PRE_PEAK_REMINDER_DAYS
    ) {
      await nativeMod.schedulePrePeakReminder?.(peakHour);
    } else {
      await nativeMod.cancelPrePeakReminder?.();
    }
  } catch {
    // Non-blocking: never fail UI mutations if OEM AlarmManager rejects background call.
  }
}

/** Fires an on-device Android OS quota warning (<=20% or <=0%) from manual foreground mutations. */
export async function postQuotaAlertNative(
  alert: AlertThreshold,
  remainingAmount: number
): Promise<void> {
  const nativeMod = getNativeModule();
  if (!nativeMod?.postQuotaThresholdAlert) return;
  try {
    await nativeMod.postQuotaThresholdAlert(
      alert,
      Math.max(0, Math.trunc(remainingAmount))
    );
  } catch {
    // Graceful no-op when POST_NOTIFICATIONS is denied.
  }
}

/** Triggers an immediate read-only refresh of any pinned Android Pocket Token widgets. */
export async function refreshPocketWidgetNative(): Promise<void> {
  const nativeMod = getNativeModule();
  if (!nativeMod?.refreshPocketWidget) return;
  try {
    await nativeMod.refreshPocketWidget();
  } catch {
    // Ignore when no widget is pinned.
  }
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
