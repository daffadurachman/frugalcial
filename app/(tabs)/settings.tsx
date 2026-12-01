import React, { useEffect, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { FontScaleMode, RolloverPolicy } from '../../src/domain/types';
import { formatIdr, parseIdrAmount } from '../../src/domain/idr';
import {
  buildOAuthRedirectUrl,
  createDriveSyncClient,
  parseOAuthRedirectFragment,
} from '../../src/backup/driveClient';
import { syncRulesFromRemote } from '../../src/parser/ruleSyncClient';
import { useLedger } from '../../src/ui/LedgerProvider';
import {
  computeEffectiveFontScale,
  MIN_TOUCH_TARGET,
  scaledFont,
} from '../../src/ui/accessibility';
import { COLORS, RADIUS, SPACING, TABULAR_NUMS } from '../../src/ui/theme';

const RULES_JSON_URL =
  'https://raw.githubusercontent.com/frugalcial/frugalcial-rules/main/rules.v1.json';
const SAWERIA_URL = 'https://saweria.co/frugalcial';
const KOFI_URL = 'https://ko-fi.com/frugalcial';
const GITHUB_ISSUES_URL = 'https://github.com/frugalcial/frugalcial/issues/new';

export default function SettingsScreen() {
  const { fontScale: osScale } = useWindowDimensions();
  const {
    isReady,
    db,
    backupService,
    settings,
    mutedPackages,
    updateSettings,
    setBaseQuota,
    unmutePackage,
    refresh,
  } = useLedger();

  const [quotaDraft, setQuotaDraft] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [driveClientId, setDriveClientId] = useState('');
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const parsed = parseOAuthRedirectFragment(window.location.hash);
    if (parsed?.accessToken) {
      setDriveToken(parsed.accessToken);
      setStatusMessage('Sesi Google Drive aktif. Pilih Unggah atau Pulihkan dari Cloud.');
    }
  }, []);

  if (!isReady || !settings) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Memuat setelan...</Text>
      </View>
    );
  }

  const effectiveScale = computeEffectiveFontScale(osScale, settings.font_scale);

  async function handleSaveQuota() {
    const val = Number((quotaDraft || String(settings!.base_daily_allocation)).replace(/\D/g, ''));
    try {
      const valid = parseIdrAmount(val);
      await setBaseQuota(valid);
      setStatusMessage(`Kuota harian diperbarui ke ${formatIdr(valid)}.`);
    } catch {
      setStatusMessage('Enter a daily quota greater than Rp0.');
    }
  }

  async function handleExportBackup() {
    if (!backupService || !passphrase) {
      setStatusMessage('Masukkan passphrase sebelum ekspor .frugalcial.');
      return;
    }
    try {
      const { blob } = await backupService.exportEncrypted(passphrase);
      setStatusMessage(
        `Snapshot terenkripsi (${blob.byteLength} bytes) siap disimpan. Simpan passphrase baik-baik.`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal ekspor backup.');
    }
  }

  async function handleStartDriveOAuth() {
    if (!driveClientId.trim()) {
      setStatusMessage('Masukkan Google OAuth Client ID Anda (mode bypass/fork).');
      return;
    }
    const redirectUri =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? `${window.location.origin}/settings`
        : 'frugalcial://oauth';
    const url = buildOAuthRedirectUrl({
      clientId: driveClientId.trim(),
      redirectUri,
      state: 'frugalcial_drive_sync',
    });
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.assign(url);
    } else {
      await Linking.openURL(url);
    }
  }

  async function handleDrivePush() {
    if (!backupService || !driveToken || !passphrase) {
      setStatusMessage('Pastikan sesi Google Drive aktif dan passphrase terisi.');
      return;
    }
    try {
      const client = createDriveSyncClient();
      const existing = await client.findLatestBackupFile(driveToken);
      const { blob } = await backupService.exportEncrypted(passphrase);
      const uploaded = await client.uploadEncryptedBackup(
        driveToken,
        blob,
        existing?.fileId ?? null
      );
      setStatusMessage(
        `Backup terenkripsi tersimpan ke appDataFolder (${uploaded.fileId}).`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal unggah ke Drive.');
    }
  }

  async function handleDrivePullReplace() {
    if (!backupService || !driveToken || !passphrase) {
      setStatusMessage('Pastikan sesi Google Drive aktif dan passphrase terisi.');
      return;
    }
    try {
      const client = createDriveSyncClient();
      const existing = await client.findLatestBackupFile(driveToken);
      if (!existing) {
        setStatusMessage('Belum ada backup terenkripsi di Google Drive Anda.');
        return;
      }
      const blob = await client.downloadEncryptedBackup(driveToken, existing.fileId);
      await backupService.restoreEncrypted(blob, passphrase);
      await refresh();
      setStatusMessage('Data lokal diganti atomik dari backup Google Drive.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal pulihkan dari Drive.');
    }
  }

  async function handleSyncRules() {
    if (!db) return;
    try {
      const res = await syncRulesFromRemote(fetch, db, RULES_JSON_URL);
      await refresh();
      setStatusMessage(
        res.status === 'not_modified'
          ? 'Aturan bank sudah versi terbaru.'
          : `${res.count} aturan bank diperbarui aman.`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal sinkron aturan.');
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.column}>
        <View style={styles.card}>
          <Text style={[styles.cardTitle, { fontSize: scaledFont(15, effectiveScale) }]}>
            Kuota & Rollover
          </Text>
          <TextInput
            value={quotaDraft || String(settings.base_daily_allocation)}
            onChangeText={(t) => setQuotaDraft(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
            style={[styles.input, TABULAR_NUMS]}
          />
          <Pressable onPress={() => void handleSaveQuota()} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Simpan Kuota Dasar</Text>
          </Pressable>

          <View style={styles.row}>
            {(['save', 'accumulate', 'ask'] as readonly RolloverPolicy[]).map(
              (mode) => (
                <Pressable
                  key={mode}
                  onPress={() => void updateSettings({ rollover_mode: mode })}
                  style={[
                    styles.pill,
                    settings.rollover_mode === mode && styles.pillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.pillText,
                      settings.rollover_mode === mode && styles.pillTextActive,
                    ]}
                  >
                    {mode}
                  </Text>
                </Pressable>
              )
            )}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={[styles.cardTitle, { fontSize: scaledFont(15, effectiveScale) }]}>
            Penangkapan Notifikasi & Privasi
          </Text>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Auto-deduct verified bank alerts</Text>
            <Switch
              testID="auto-deduct-switch"
              value={settings.auto_log_high_confidence}
              onValueChange={(v) =>
                void updateSettings({ auto_log_high_confidence: v })
              }
            />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Simpan teks asli notifikasi lokal</Text>
            <Switch
              value={settings.store_raw_payload}
              onValueChange={(v) => void updateSettings({ store_raw_payload: v })}
            />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Peringatan batas 20% & 0%</Text>
            <Switch
              value={settings.alerts_enabled}
              onValueChange={(v) => void updateSettings({ alerts_enabled: v })}
            />
          </View>
          <Pressable onPress={() => void handleSyncRules()} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Update Bank Parser Rules</Text>
          </Pressable>

          {mutedPackages.length > 0 ? (
            <View style={styles.mutedList}>
              <Text style={styles.muted}>Aplikasi dibisukan:</Text>
              {mutedPackages.map((m) => (
                <Pressable
                  key={m.package_name}
                  onPress={() => void unmutePackage(m.package_name)}
                  style={styles.mutedItem}
                >
                  <Text style={styles.switchLabel}>{m.package_name}</Text>
                  <Text style={styles.linkText}>Aktifkan lagi</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={[styles.cardTitle, { fontSize: scaledFont(15, effectiveScale) }]}>
            Tampilan & Aksesibilitas
          </Text>
          <View style={styles.row}>
            {(['normal', 'large', 'xlarge'] as readonly FontScaleMode[]).map(
              (scaleMode) => (
                <Pressable
                  key={scaleMode}
                  onPress={() => void updateSettings({ font_scale: scaleMode })}
                  style={[
                    styles.pill,
                    settings.font_scale === scaleMode && styles.pillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.pillText,
                      settings.font_scale === scaleMode && styles.pillTextActive,
                    ]}
                  >
                    {scaleMode === 'normal'
                      ? '1.0x'
                      : scaleMode === 'large'
                      ? '1.2x'
                      : '1.35x'}
                  </Text>
                </Pressable>
              )
            )}
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Compact Mode</Text>
            <Switch
              value={settings.compact_mode}
              onValueChange={(v) => void updateSettings({ compact_mode: v })}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={[styles.cardTitle, { fontSize: scaledFont(15, effectiveScale) }]}>
            Backup E2EE (.frugalcial)
          </Text>
          <Text style={styles.muted}>
            Zero-knowledge E2EE: jika passphrase hilang, data tidak dapat dipulihkan.
          </Text>
          <TextInput
            value={passphrase}
            onChangeText={setPassphrase}
            secureTextEntry
            placeholder="Passphrase enkripsi"
            style={styles.input}
          />
          <Pressable
            onPress={() => void handleExportBackup()}
            style={styles.secondaryBtn}
          >
            <Text style={styles.secondaryBtnText}>Buat Snapshot Terenkripsi</Text>
          </Pressable>
          <TextInput
            value={driveClientId}
            onChangeText={setDriveClientId}
            placeholder="Google OAuth Client ID (opsional)"
            style={styles.input}
          />
          <View style={styles.row}>
            <Pressable
              onPress={() => void handleStartDriveOAuth()}
              style={styles.pill}
            >
              <Text style={styles.pillText}>Hubungkan Google Drive</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleDrivePush()}
              style={styles.pill}
            >
              <Text style={styles.pillText}>Unggah (Keep Local)</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleDrivePullReplace()}
              style={styles.pill}
            >
              <Text style={styles.pillText}>Pulihkan (Replace)</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={[styles.cardTitle, { fontSize: scaledFont(15, effectiveScale) }]}>
            Dukungan & Masukan
          </Text>
          <View style={styles.row}>
            <Pressable
              onPress={() => void Linking.openURL(SAWERIA_URL)}
              style={styles.pill}
            >
              <Text style={styles.pillText}>Saweria</Text>
            </Pressable>
            <Pressable
              onPress={() => void Linking.openURL(KOFI_URL)}
              style={styles.pill}
            >
              <Text style={styles.pillText}>Ko-fi</Text>
            </Pressable>
            <Pressable
              onPress={() => void Linking.openURL(GITHUB_ISSUES_URL)}
              style={styles.pill}
            >
              <Text style={styles.pillText}>GitHub Issues</Text>
            </Pressable>
          </View>
        </View>

        {statusMessage ? (
          <View style={styles.statusBox}>
            <Text style={styles.statusText}>{statusMessage}</Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bgCanvas,
  },
  container: {
    padding: SPACING.lg,
    backgroundColor: COLORS.bgCanvas,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 760,
    gap: SPACING.lg,
  },
  card: {
    backgroundColor: COLORS.bgSurface,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  cardTitle: {
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.bgCanvas,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  pill: {
    flex: 1,
    minWidth: 88,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  pillActive: {
    backgroundColor: COLORS.textPrimary,
    borderColor: COLORS.textPrimary,
  },
  pillText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  pillTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  switchRow: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  switchLabel: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
  },
  secondaryBtn: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: COLORS.textPrimary,
    fontWeight: '600',
    fontSize: 13,
  },
  muted: {
    color: COLORS.textMuted,
    fontSize: 13,
  },
  mutedList: {
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  mutedItem: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  linkText: {
    color: COLORS.accent,
    fontWeight: '600',
  },
  statusBox: {
    backgroundColor: COLORS.bgSurface,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  statusText: {
    color: COLORS.textPrimary,
    fontSize: 13,
  },
});
