import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { NativeModules, Platform } from 'react-native';
import { describe, expect, jest, test } from '@jest/globals';
import defaultRules from '../../src/parser/defaultRules.json';
import { CATEGORY_KEYWORD_PATTERNS } from '../../src/parser/categoryClassifier';
import * as androidBridge from '../../src/native/androidBridge';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../withFrugalcialAndroid');

describe('Expo Config Plugin, Kotlin Native Services, Alarm Reminder & Pocket Widget', () => {
  test('applies AndroidManifest permissions, AD_ID removal, listener service, reminder receiver, and widget provider idempotently', () => {
    const mockManifest: {
      manifest: {
        $: Record<string, string>;
        'uses-permission': Array<{ $: Record<string, string> }>;
        application: Array<{
          $: Record<string, string>;
          service: Array<{ $: Record<string, string> }>;
          receiver: Array<{
            $: Record<string, string>;
            'intent-filter'?: unknown[];
            'meta-data'?: Array<{ $: Record<string, string> }>;
          }>;
        }>;
      };
    } = {
      manifest: {
        $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
        'uses-permission': [
          { $: { 'android:name': 'com.google.android.gms.permission.AD_ID' } },
        ],
        application: [
          {
            $: { 'android:name': '.MainApplication' },
            service: [],
            receiver: [],
          },
        ],
      },
    };

    plugin.applyFrugalcialAndroidManifest(mockManifest);
    plugin.applyFrugalcialAndroidManifest(mockManifest);

    expect(mockManifest.manifest.$['xmlns:tools']).toBe(
      'http://schemas.android.com/tools'
    );

    const permissions = mockManifest.manifest['uses-permission'];
    const adId = permissions.find(
      (p) =>
        p.$['android:name'] === 'com.google.android.gms.permission.AD_ID'
    );
    expect(adId?.$['tools:node']).toBe('remove');

    const postNotif = permissions.filter(
      (p) =>
        p.$['android:name'] === 'android.permission.POST_NOTIFICATIONS'
    );
    expect(postNotif).toHaveLength(1);

    const bootPerm = permissions.filter(
      (p) =>
        p.$['android:name'] === 'android.permission.RECEIVE_BOOT_COMPLETED'
    );
    expect(bootPerm).toHaveLength(1);

    // Must never request SCHEDULE_EXACT_ALARM
    const exactAlarm = permissions.find((p) =>
      p.$['android:name']?.includes('SCHEDULE_EXACT_ALARM')
    );
    expect(exactAlarm).toBeUndefined();

    const services = mockManifest.manifest.application[0]!.service;
    expect(services).toHaveLength(1);
    expect(services[0]?.$['android:permission']).toBe(
      'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE'
    );

    const receivers = mockManifest.manifest.application[0]!.receiver;
    expect(receivers).toHaveLength(3);
    const receiverNames = receivers.map((r) => r.$['android:name']);
    expect(receiverNames).toEqual(
      expect.arrayContaining([
        'id.frugalcial.app.notifications.FrugalcialNotificationActionReceiver',
        'id.frugalcial.app.notifications.FrugalcialReminderReceiver',
        'id.frugalcial.app.notifications.FrugalcialPocketWidgetProvider',
      ])
    );

    const widgetReceiver = receivers.find((r) =>
      r.$['android:name']?.includes('FrugalcialPocketWidgetProvider')
    );
    expect(widgetReceiver?.['meta-data']?.[0]?.$['android:resource']).toBe(
      '@xml/frugalcial_pocket_widget_info'
    );
  });

  test('injects FrugalcialPackage into MainApplication.kt and copies Kotlin + XML widget resources cleanly', () => {
    const sampleMainApp = `package id.frugalcial.app
import expo.modules.ApplicationLifecycleDispatcher
class MainApplication : Application() {
  override val reactNativeHost: ReactNativeHost = object : DefaultReactNativeHost(this) {
    override fun getPackages(): List<ReactPackage> =
      PackageList(this).packages.apply {
        // Packages added manually:
      }
  }
}`;
    const once = plugin.injectFrugalcialPackage(sampleMainApp);
    const twice = plugin.injectFrugalcialPackage(once);
    expect(once).toContain('import id.frugalcial.app.notifications.FrugalcialPackage');
    expect(once).toContain('add(FrugalcialPackage())');
    expect(twice).toBe(once);

    const tmpPlatformRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), 'frugalcial-android-mod-')
    );
    try {
      plugin.copyFrugalcialAndroidFiles(tmpPlatformRoot);
      const ktTarget = path.join(
        tmpPlatformRoot,
        'app/src/main/java/id/frugalcial/app/notifications'
      );
      expect(
        fs.existsSync(path.join(ktTarget, 'FrugalcialPocketWidgetProvider.kt'))
      ).toBe(true);
      expect(
        fs.existsSync(path.join(ktTarget, 'FrugalcialReminderReceiver.kt'))
      ).toBe(true);
      const resTarget = path.join(tmpPlatformRoot, 'app/src/main/res');
      expect(
        fs.existsSync(
          path.join(resTarget, 'layout/frugalcial_pocket_widget.xml')
        )
      ).toBe(true);
      expect(
        fs.existsSync(
          path.join(resTarget, 'xml/frugalcial_pocket_widget_info.xml')
        )
      ).toBe(true);
      expect(
        fs.existsSync(
          path.join(resTarget, 'drawable/frugalcial_widget_bg.xml')
        )
      ).toBe(true);
      expect(
        fs.existsSync(
          path.join(resTarget, 'drawable/frugalcial_widget_fab_bg.xml')
        )
      ).toBe(true);
    } finally {
      fs.rmSync(tmpPlatformRoot, { recursive: true, force: true });
    }
  });

  test('all 8 Kotlin files & widget XML enforce WAL, Indonesian shade buttons, category parity, 5-day alarm guard, and privacy-masked widget', () => {
    const kotlinDir = path.resolve(__dirname, '../android');
    const requiredFiles = [
      'FrugalcialDbHelper.kt',
      'FrugalcialParser.kt',
      'FrugalcialNotificationListenerService.kt',
      'FrugalcialNotificationActionReceiver.kt',
      'FrugalcialNotificationModule.kt',
      'FrugalcialPackage.kt',
      'FrugalcialReminderReceiver.kt',
      'FrugalcialPocketWidgetProvider.kt',
    ];
    for (const file of requiredFiles) {
      expect(fs.existsSync(path.join(kotlinDir, file))).toBe(true);
    }

    const dbHelper = fs.readFileSync(
      path.join(kotlinDir, 'FrugalcialDbHelper.kt'),
      'utf8'
    );
    expect(dbHelper).toContain('PRAGMA journal_mode = WAL');
    expect(dbHelper).toContain('PRAGMA foreign_keys = ON');
    expect(dbHelper).toContain('PRAGMA busy_timeout = 5000');
    expect(dbHelper).toContain('.moveToFirst()');
    expect(dbHelper).toContain('beginTransactionNonExclusive()');
    expect(dbHelper).toContain('hasRulesForPackage');
    expect(dbHelper).toContain('"SQLite"');
    expect(dbHelper).toContain('frugalcial_v1.db');
    expect(dbHelper).toContain('ABS(created_at_ms - ?) <= 60000');
    expect(dbHelper).toContain('auto_log_high_confidence');
    expect(dbHelper).toContain('muted_packages');
    expect(dbHelper).not.toContain('put("category", "jajan")');
    expect(dbHelper).toContain('put("category", safeCategory)');
    expect(dbHelper).toContain('readTodayWidgetSnapshot');
    expect(dbHelper).toContain('(!hasTodayRow || todayCarryover == 0L) && settings.rolloverMode == "accumulate"');
    expect(dbHelper).toContain('readPrePeakSummary');
    expect(dbHelper).toContain('privacy_mask_enabled');

    const receiver = fs.readFileSync(
      path.join(kotlinDir, 'FrugalcialNotificationActionReceiver.kt'),
      'utf8'
    );
    expect(receiver).toContain('.use {');
    expect(receiver).toContain('FrugalcialPocketWidgetProvider.updateAllNow');

    const listener = fs.readFileSync(
      path.join(kotlinDir, 'FrugalcialNotificationListenerService.kt'),
      'utf8'
    );
    expect(listener).toContain('EXTRA_BIG_TEXT');
    expect(listener).toContain('FLAG_GROUP_SUMMARY');
    expect(listener).toContain('FLAG_ONGOING_EVENT');
    expect(listener).toContain('onListenerConnected');
    expect(listener).toContain('onListenerDisconnected');
    expect(listener).toContain('areNotificationsEnabled');
    expect(listener).toContain('worker.shutdown()');
    expect(listener).toContain('FrugalcialNotificationActionReceiver');
    expect(listener).toContain('"Konfirmasi"');
    expect(listener).toContain('"Abaikan"');
    expect(listener).not.toContain('.addAction(0, "Confirm"');
    expect(listener).not.toContain('.addAction(0, "Ignore"');
    expect(listener).toContain('postPrePeakNotification');

    const reminderSrc = fs.readFileSync(
      path.join(kotlinDir, 'FrugalcialReminderReceiver.kt'),
      'utf8'
    );
    expect(reminderSrc).toContain('setAndAllowWhileIdle');
    expect(reminderSrc).toContain('distinctExpenseDays >= 5');
    expect(reminderSrc).toContain('ACTION_BOOT_COMPLETED');
    expect(reminderSrc).toContain('ACTION_WIDGET_MIDNIGHT_REFRESH');
    expect(reminderSrc).toContain('FrugalcialPocketWidgetProvider.updateAllNow');

    const widgetSrc = fs.readFileSync(
      path.join(kotlinDir, 'FrugalcialPocketWidgetProvider.kt'),
      'utf8'
    );
    expect(widgetSrc).toContain('fun updateAllNow');
    expect(widgetSrc).toContain('Rp ••••••');
    expect(widgetSrc).toContain('frugalcial://add-transaction?type=expense');
    expect(widgetSrc).toContain('readTodayWidgetSnapshot');
    expect(widgetSrc).toContain('widget_progress_caution');
    expect(widgetSrc).toContain('widget_progress_critical');
    expect(widgetSrc).toContain('widget_progress_depleted');

    const widgetLayout = fs.readFileSync(
      path.join(kotlinDir, 'res/layout/frugalcial_pocket_widget.xml'),
      'utf8'
    );
    expect(widgetLayout).toContain('#0B1D06');
    expect(widgetLayout).toContain('#7CD644');
    expect(widgetLayout).toContain('#133009');
    expect(widgetLayout).toContain('#E6A82E');
    expect(widgetLayout).toContain('#E06D3B');
    expect(widgetLayout).toContain('#D64545');
    expect(widgetLayout).toContain('android:layout_width="48dp"');
    expect(widgetLayout).toContain('android:layout_height="48dp"');

    const widgetInfo = fs.readFileSync(
      path.join(kotlinDir, 'res/xml/frugalcial_pocket_widget_info.xml'),
      'utf8'
    );
    expect(widgetInfo).toContain('android:minHeight="64dp"');

    const moduleSrc = fs.readFileSync(
      path.join(kotlinDir, 'FrugalcialNotificationModule.kt'),
      'utf8'
    );
    expect(moduleSrc).toContain('requestRebind');
    expect(moduleSrc).toContain('isIgnoringBatteryOptimizations');
    expect(moduleSrc).toContain('ACTION_APPLICATION_DETAILS_SETTINGS');
    expect(moduleSrc).toContain('resolveActivity');
    expect(moduleSrc).toContain('fun schedulePrePeakReminder');
    expect(moduleSrc).toContain('fun cancelPrePeakReminder');
    expect(moduleSrc).toContain('fun postQuotaThresholdAlert');
    expect(moduleSrc).toContain('fun refreshPocketWidget');
    expect(moduleSrc).toContain('fun savePreRestoreBackup');
    expect(moduleSrc).toContain('fun readLatestPreRestoreBackup');
    expect(moduleSrc).toContain('pre_restore_backups');

    const parserSrc = fs.readFileSync(
      path.join(kotlinDir, 'FrugalcialParser.kt'),
      'utf8'
    );
    expect(parserSrc).toContain('512');
    expect(parserSrc).toContain('validateRegexSafety');
    expect(parserSrc).toContain('[.,]+$');
    expect(parserSrc).toContain('classifyCategory');
    for (const rule of defaultRules) {
      expect(parserSrc).toContain(rule.rule_id);
      expect(parserSrc).toContain(rule.package_name);
    }
    for (const pattern of Object.values(CATEGORY_KEYWORD_PATTERNS)) {
      expect(parserSrc).toContain(pattern);
    }
  });

  test('androidBridge helpers enforce 5-day pre-peak guard and invoke native methods only on Android', async () => {
    const origOS = Platform.OS;
    const origMod = NativeModules.FrugalcialNotificationModule;
    const scheduleMock = jest.fn<(_h: number) => Promise<boolean>>(async () => true);
    const cancelMock = jest.fn<() => Promise<boolean>>(async () => true);
    const alertMock = jest.fn<(_a: string, _r: number) => Promise<boolean>>(async () => true);
    const widgetMock = jest.fn<() => Promise<boolean>>(async () => true);

    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    NativeModules.FrugalcialNotificationModule = {
      schedulePrePeakReminder: scheduleMock,
      cancelPrePeakReminder: cancelMock,
      postQuotaThresholdAlert: alertMock,
      refreshPocketWidget: widgetMock,
    };

    try {
      // < 5 distinct expense days -> cancels rather than schedules
      await (androidBridge as unknown as {
        syncPrePeakReminderNative: (
          enabled: boolean,
          peakHour: number | null,
          distinctDays: number
        ) => Promise<void>;
      }).syncPrePeakReminderNative(true, 19, 3);
      expect(cancelMock).toHaveBeenCalledTimes(1);
      expect(scheduleMock).not.toHaveBeenCalled();

      // >= 5 distinct expense days -> schedules peakHour
      await (androidBridge as unknown as {
        syncPrePeakReminderNative: (
          enabled: boolean,
          peakHour: number | null,
          distinctDays: number
        ) => Promise<void>;
      }).syncPrePeakReminderNative(true, 19, 5);
      expect(scheduleMock).toHaveBeenCalledWith(19);

      await (androidBridge as unknown as {
        postQuotaAlertNative: (alert: 'low_20' | 'depleted_0', rem: number) => Promise<void>;
        refreshPocketWidgetNative: () => Promise<void>;
      }).postQuotaAlertNative('low_20', 18_000);
      expect(alertMock).toHaveBeenCalledWith('low_20', 18_000);

      await (androidBridge as unknown as {
        refreshPocketWidgetNative: () => Promise<void>;
      }).refreshPocketWidgetNative();
      expect(widgetMock).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: origOS, configurable: true });
      NativeModules.FrugalcialNotificationModule = origMod;
    }
  });
});
