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
const PACKAGE_IMPORT =
  'import id.frugalcial.app.notifications.FrugalcialPackage';

function applyFrugalcialAndroidManifest(androidManifest) {
  const manifest = androidManifest.manifest;
  manifest.$ = manifest.$ || {};
  manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

  manifest['uses-permission'] = manifest['uses-permission'] || [];
  const permissions = manifest['uses-permission'];

  const hasPostNotif = permissions.some(
    (p) => p?.$?.['android:name'] === 'android.permission.POST_NOTIFICATIONS'
  );
  if (!hasPostNotif) {
    permissions.push({
      $: { 'android:name': 'android.permission.POST_NOTIFICATIONS' },
    });
  }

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
    const hasReceiver = app.receiver.some(
      (r) => r?.$?.['android:name'] === RECEIVER_CLASS
    );
    if (!hasReceiver) {
      app.receiver.push({
        $: {
          'android:name': RECEIVER_CLASS,
          'android:exported': 'false',
        },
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
      const targetDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app/src/main/java/id/frugalcial/app/notifications'
      );
      fs.mkdirSync(targetDir, { recursive: true });
      const sourceDir = path.resolve(__dirname, 'android');
      for (const file of fs.readdirSync(sourceDir)) {
        if (file.endsWith('.kt')) {
          fs.copyFileSync(
            path.join(sourceDir, file),
            path.join(targetDir, file)
          );
        }
      }
      return cfg;
    },
  ]);

  return config;
}

module.exports = withFrugalcialAndroid;
module.exports.applyFrugalcialAndroidManifest = applyFrugalcialAndroidManifest;
module.exports.injectFrugalcialPackage = injectFrugalcialPackage;
