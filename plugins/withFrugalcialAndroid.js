const fs = require('node:fs');
const path = require('node:path');
const {
  withAndroidManifest,
  withMainApplication,
  withDangerousMod,
} = require('@expo/config-plugins');

const LISTENER_CLASS =
  'id.frugalcial.app.notifications.FrugalcialNotificationListenerService';
const RECEIVER_CLASS =
  'id.frugalcial.app.notifications.FrugalcialNotificationActionReceiver';
const REMINDER_RECEIVER_CLASS =
  'id.frugalcial.app.notifications.FrugalcialReminderReceiver';
const WIDGET_PROVIDER_CLASS =
  'id.frugalcial.app.notifications.FrugalcialPocketWidgetProvider';
const PACKAGE_IMPORT =
  'import id.frugalcial.app.notifications.FrugalcialPackage';

function ensurePermission(permissions, name) {
  const exists = permissions.some((p) => p?.$?.['android:name'] === name);
  if (!exists) {
    permissions.push({ $: { 'android:name': name } });
  }
}

function applyFrugalcialAndroidManifest(androidManifest) {
  const manifest = androidManifest.manifest;
  manifest.$ = manifest.$ || {};
  manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

  manifest['uses-permission'] = manifest['uses-permission'] || [];
  const permissions = manifest['uses-permission'];

  ensurePermission(permissions, 'android.permission.POST_NOTIFICATIONS');
  ensurePermission(permissions, 'android.permission.RECEIVE_BOOT_COMPLETED');

  const adIdIdx = permissions.findIndex(
    (p) =>
      p?.$?.['android:name'] === 'com.google.android.gms.permission.AD_ID'
  );
  if (adIdIdx >= 0) {
    permissions[adIdIdx].$['tools:node'] = 'remove';
  } else {
    permissions.push({
      $: {
        'android:name': 'com.google.android.gms.permission.AD_ID',
        'tools:node': 'remove',
      },
    });
  }

  const app = manifest.application?.[0];
  if (app) {
    app.service = app.service || [];
    const hasService = app.service.some(
      (s) => s?.$?.['android:name'] === LISTENER_CLASS
    );
    if (!hasService) {
      app.service.push({
        $: {
          'android:name': LISTENER_CLASS,
          'android:label': 'Frugalcial Notification Listener',
          'android:permission':
            'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
          'android:exported': 'true',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name':
                    'android.service.notification.NotificationListenerService',
                },
              },
            ],
          },
        ],
      });
    }

    app.receiver = app.receiver || [];
    const hasActionReceiver = app.receiver.some(
      (r) => r?.$?.['android:name'] === RECEIVER_CLASS
    );
    if (!hasActionReceiver) {
      app.receiver.push({
        $: {
          'android:name': RECEIVER_CLASS,
          'android:exported': 'false',
        },
      });
    }

    const hasReminderReceiver = app.receiver.some(
      (r) => r?.$?.['android:name'] === REMINDER_RECEIVER_CLASS
    );
    if (!hasReminderReceiver) {
      app.receiver.push({
        $: {
          'android:name': REMINDER_RECEIVER_CLASS,
          'android:exported': 'false',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
              { $: { 'android:name': 'android.intent.action.TIMEZONE_CHANGED' } },
              { $: { 'android:name': 'android.intent.action.DATE_CHANGED' } },
            ],
          },
        ],
      });
    }

    const hasWidgetProvider = app.receiver.some(
      (r) => r?.$?.['android:name'] === WIDGET_PROVIDER_CLASS
    );
    if (!hasWidgetProvider) {
      app.receiver.push({
        $: {
          'android:name': WIDGET_PROVIDER_CLASS,
          'android:label': 'Pocket Token Frugalcial',
          'android:exported': 'true',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name': 'android.appwidget.action.APPWIDGET_UPDATE',
                },
              },
            ],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/frugalcial_pocket_widget_info',
            },
          },
        ],
      });
    }
  }

  return androidManifest;
}

function injectFrugalcialPackage(contents) {
  let updated = contents;
  if (!updated.includes(PACKAGE_IMPORT)) {
    updated = updated.replace(
      /(package\s+[^\n]+\n)/,
      `$1${PACKAGE_IMPORT}\n`
    );
  }
  if (!updated.includes('add(FrugalcialPackage())')) {
    updated = updated.replace(
      /(\/\/\s*Packages added manually[^\n]*\n)/,
      '$1        add(FrugalcialPackage())\n'
    );
    if (!updated.includes('add(FrugalcialPackage())')) {
      updated = updated.replace(
        /(PackageList\(this\)\.packages\.apply\s*\{\s*\n)/,
        '$1        add(FrugalcialPackage())\n'
      );
    }
  }
  return updated;
}

function copyFrugalcialAndroidFiles(platformProjectRoot) {
  const targetKtDir = path.join(
    platformProjectRoot,
    'app/src/main/java/id/frugalcial/app/notifications'
  );
  fs.mkdirSync(targetKtDir, { recursive: true });
  const sourceDir = path.resolve(__dirname, 'android');
  for (const file of fs.readdirSync(sourceDir)) {
    if (file.endsWith('.kt')) {
      fs.copyFileSync(
        path.join(sourceDir, file),
        path.join(targetKtDir, file)
      );
    }
  }

  const sourceResDir = path.join(sourceDir, 'res');
  if (fs.existsSync(sourceResDir)) {
    for (const subDir of ['layout', 'xml', 'drawable']) {
      const fromSub = path.join(sourceResDir, subDir);
      if (!fs.existsSync(fromSub)) continue;
      const toSub = path.join(platformProjectRoot, 'app/src/main/res', subDir);
      fs.mkdirSync(toSub, { recursive: true });
      for (const file of fs.readdirSync(fromSub)) {
        if (file.endsWith('.xml')) {
          fs.copyFileSync(path.join(fromSub, file), path.join(toSub, file));
        }
      }
    }
  }
}

function withFrugalcialAndroid(config) {
  config = withAndroidManifest(config, (cfg) => {
    cfg.modResults = applyFrugalcialAndroidManifest(cfg.modResults);
    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    cfg.modResults.contents = injectFrugalcialPackage(cfg.modResults.contents);
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      copyFrugalcialAndroidFiles(cfg.modRequest.platformProjectRoot);
      return cfg;
    },
  ]);

  return config;
}

module.exports = withFrugalcialAndroid;
module.exports.applyFrugalcialAndroidManifest = applyFrugalcialAndroidManifest;
module.exports.injectFrugalcialPackage = injectFrugalcialPackage;
module.exports.copyFrugalcialAndroidFiles = copyFrugalcialAndroidFiles;
