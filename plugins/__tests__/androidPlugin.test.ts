import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, test } from '@jest/globals';
import defaultRules from '../../src/parser/defaultRules.json';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../withFrugalcialAndroid');

describe('Expo Config Plugin & Kotlin NotificationListenerService', () => {
  test('applies AndroidManifest permissions, AD_ID removal, listener service, and shade receiver idempotently', () => {
    const mockManifest: {
      manifest: {
        $: Record<string, string>;
        'uses-permission': Array<{ $: Record<string, string> }>;
        application: Array<{
          $: Record<string, string>;
          service: Array<{ $: Record<string, string> }>;
          receiver: Array<{ $: Record<string, string> }>;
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

    const services = mockManifest.manifest.application[0]!.service;
    expect(services).toHaveLength(1);
    expect(services[0]?.$['android:permission']).toBe(
      'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE'
    );

    const receivers = mockManifest.manifest.application[0]!.receiver;
    expect(receivers).toHaveLength(1);
    expect(receivers[0]?.$['android:name']).toContain(
      'FrugalcialNotificationActionReceiver'
    );
  });

  test('injects FrugalcialPackage into MainApplication.kt idempotently', () => {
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
  });

  test('all 6 Kotlin native files implement WAL, bigText, flags, 60s dedup, shade receiver, and default rules parity', () => {
    const kotlinDir = path.resolve(__dirname, '../android');
    const requiredFiles = [
      'FrugalcialDbHelper.kt',
      'FrugalcialParser.kt',
      'FrugalcialNotificationListenerService.kt',
      'FrugalcialNotificationActionReceiver.kt',
      'FrugalcialNotificationModule.kt',
      'FrugalcialPackage.kt',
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

    const receiver = fs.readFileSync(
      path.join(kotlinDir, 'FrugalcialNotificationActionReceiver.kt'),
      'utf8'
    );
    expect(receiver).toContain('.use {');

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

    const moduleSrc = fs.readFileSync(
      path.join(kotlinDir, 'FrugalcialNotificationModule.kt'),
      'utf8'
    );
    expect(moduleSrc).toContain('requestRebind');
    expect(moduleSrc).toContain('isIgnoringBatteryOptimizations');
    expect(moduleSrc).toContain('ACTION_APPLICATION_DETAILS_SETTINGS');
    expect(moduleSrc).toContain('resolveActivity');

    const parserSrc = fs.readFileSync(
      path.join(kotlinDir, 'FrugalcialParser.kt'),
      'utf8'
    );
    expect(parserSrc).toContain('512');
    expect(parserSrc).toContain('validateRegexSafety');
    expect(parserSrc).toContain('[.,]+$');
    for (const rule of defaultRules) {
      expect(parserSrc).toContain(rule.package_name);
    }
  });
});
