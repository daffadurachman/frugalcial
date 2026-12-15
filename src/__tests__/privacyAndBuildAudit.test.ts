import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, test } from '@jest/globals';

const ROOT = path.resolve(__dirname, '../..');

function listTsFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      results.push(...listTsFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

describe('Privacy, COOP/COEP headers, seam discipline, and anti-pattern guards', () => {
  test('app.json disables expo-updates and blocks AD_ID permission', () => {
    const appJson = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')
    );
    expect(appJson.expo.updates.enabled).toBe(false);
    expect(appJson.expo.updates.checkAutomatically).toBe('NEVER');
    expect(appJson.expo.android.blockedPermissions).toContain(
      'com.google.android.gms.permission.AD_ID'
    );
  });

  test('public/_headers and vercel.json both enforce COOP same-origin and COEP require-corp', () => {
    const cfHeaders = fs.readFileSync(
      path.join(ROOT, 'public/_headers'),
      'utf8'
    );
    expect(cfHeaders).toContain('Cross-Origin-Opener-Policy: same-origin');
    expect(cfHeaders).toContain('Cross-Origin-Embedder-Policy: require-corp');

    const vercel = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')
    );
    const headerPairs = vercel.headers[0].headers as Array<{
      key: string;
      value: string;
    }>;
    expect(headerPairs).toContainEqual({
      key: 'Cross-Origin-Opener-Policy',
      value: 'same-origin',
    });
    expect(headerPairs).toContainEqual({
      key: 'Cross-Origin-Embedder-Policy',
      value: 'require-corp',
    });
  });

  test('package.json bundles zero telemetry, crash-reporting, or ad SDK dependencies', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')
    );
    const allDeps = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ];
    const forbidden = [
      'firebase',
      '@react-native-firebase',
      'sentry',
      '@sentry',
      'segment',
      'mixpanel',
      'amplitude',
      'appsflyer',
      'fbsdk',
      'admob',
      'expo-ads',
      'expo-updates',
    ];
    for (const dep of allDeps) {
      for (const bad of forbidden) {
        expect(dep.toLowerCase()).not.toContain(bad);
      }
    }
  });

  test('source files avoid UTC toISOString date slicing, strftime UTC shifts, and direct UI SQLite imports', () => {
    const srcFiles = [
      ...listTsFiles(path.join(ROOT, 'src')),
      ...listTsFiles(path.join(ROOT, 'app')),
    ];
    for (const file of srcFiles) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text).not.toContain('.toISOString().slice(0, 10)');
      expect(text).not.toContain("strftime('%H'");
    }

    const uiFiles = [
      ...listTsFiles(path.join(ROOT, 'app')),
      ...listTsFiles(path.join(ROOT, 'src/components')),
    ];
    for (const file of uiFiles) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text).not.toContain("from 'expo-sqlite'");
      expect(text).not.toContain('openExpoSqliteExecutor');
    }
  });
});
