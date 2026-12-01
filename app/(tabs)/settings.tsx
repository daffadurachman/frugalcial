import React, { useEffect, useRef, useState } from 'react';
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
import { toLocalDate } from '../../src/domain/dates';
import { formatIdr, parseIdrAmount } from '../../src/domain/idr';
import {
  buildOAuthRedirectUrl,
  createDriveSyncClient,
  parseOAuthRedirectFragment,
} from '../../src/backup/driveClient';
import {
  exportBackupFile,
  pickBackupFile,
} from '../../src/backup/localFileTransfer';
import {
  loadAndroidBridgeState,
  type AndroidBridge,
} from '../../src/native/androidBridge';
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
const OAUTH_STATE_STORAGE_KEY = 'frugalcial_oauth_state';

function generateOAuthState(): string {
  const webCrypto = globalThis.crypto;
  if (webCrypto && typeof webCrypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    webCrypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `frug_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export default function SettingsScreen() {
  const { fontScale: osScale } = useWindowDimensions();
  const {
    isReady,
    settings,
    syncMetadata,
    mutedPackages,
    updateSettings,
    setBaseQuota,
    unmutePackage,
    exportEncryptedBackup,
    restoreEncryptedBackup,
    syncRemoteRules,
    updateSyncMetadata,
  } = useLedger();

  const [quotaDraft, setQuotaDraft] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [driveClientId, setDriveClientId] = useState('');
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [androidBridge, setAndroidBridge] = useState<AndroidBridge | null>(null);
  const oauthStateRef = useRef<string | null>(null);

  useEffect(() => {
    if (settings) {
      setQuotaDraft(String(settings.base_daily_allocation));
    }
  }, [settings]);

  useEffect(() => {
    void loadAndroidBridgeState().then(setAndroidBridge);
  }, []);

  useEffect(() => {
    const consumeOAuthHash = (fragment: string) => {
      const parsed = parseOAuthRedirectFragment(fragment);
      if (!parsed?.accessToken) return;
      const expected =
        Platform.OS === 'web' && typeof sessionStorage !== 'undefined'
          ? sessionStorage.getItem(OAUTH_STATE_STORAGE_KEY)
          : oauthStateRef.current;
      if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(OAUTH_STATE_STORAGE_KEY);
      }
      oauthStateRef.current = null;
      if (!expected || parsed.state !== expected) {
        setStatusMessage('Verifikasi state OAuth gagal. Ulangi koneksi Google Drive.');
        return;
      }
      setDriveToken(parsed.accessToken);
      setStatusMessage('Sesi Google Drive aktif. Pilih Unggah atau Pulihkan dari Cloud.');
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hash) {
      consumeOAuthHash(window.location.hash);
      try {
        window.history.replaceState(
          null,
          '',
          window.location.pathname + window.location.search
        );
      } catch {
        // Ignore restricted history API contexts.
      }
    }

    const sub = Linking.addEventListener?.('url', ({ url }) => {
      const hashIdx = url.indexOf('#');
      if (hashIdx >= 0) {
        consumeOAuthHash(url.slice(hashIdx));
      }
    });
    return () => sub?.remove?.();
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
    const val = Number(quotaDraft.replace(/\D/g, ''));
    try {
      const valid = parseIdrAmount(val);
      await setBaseQuota(valid);
      setStatusMessage(`Kuota harian diperbarui ke ${formatIdr(valid)}.`);
    } catch {
      setStatusMessage('Enter a daily quota greater than Rp0.');
    }
  }

  async function handleExportBackup() {
    if (!passphrase) {
      setStatusMessage('Masukkan passphrase sebelum ekspor .frugalcial.');
      return;
    }
    try {
      const { blob } = await exportEncryptedBackup(passphrase);
      const filename = `frugalcial-${toLocalDate(new Date())}.frugalcial`;
      const result = await exportBackupFile(blob, filename);
      setStatusMessage(result.detail);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal ekspor backup.');
    }
  }

  async function handleRestoreLocalBackup() {
    if (!passphrase) {
      setStatusMessage('Masukkan passphrase sebelum memulihkan file .frugalcial.');
      return;
    }
    try {
      const bytes = await pickBackupFile();
      if (!bytes) {
        setStatusMessage('Pemulihan lokal dibatalkan atau file tidak tersedia.');
        return;
      }
      const res = await restoreEncryptedBackup(bytes, passphrase);
      setStatusMessage(
        `Dipulihkan (${res.restored.transactions.length} transaksi). Snapshot fallback lama tersedia (${res.preRestoreFallback.transactions.length} transaksi).`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal memulihkan file.');
    }
  }

  async function handleStartDriveOAuth() {
    if (!driveClientId.trim()) {
      setStatusMessage('Masukkan Google OAuth Client ID Anda (mode bypass/fork).');
      return;
    }
    const stateNonce = generateOAuthState();
    oauthStateRef.current = stateNonce;
    if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(OAUTH_STATE_STORAGE_KEY, stateNonce);
    }
    const redirectUri =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? `${window.location.origin}/settings`
        : 'frugalcial://oauth';
    const url = buildOAuthRedirectUrl({
      clientId: driveClientId.trim(),
      redirectUri,
      state: stateNonce,
    });
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.assign(url);
    } else {
      await Linking.openURL(url);
    }
  }

  async function handleDrivePush() {
    if (!driveToken || !passphrase) {
      setStatusMessage('Pastikan sesi Google Drive aktif dan passphrase terisi.');
      return;
    }
    try {
      const client = createDriveSyncClient();
      const existing = await client.findLatestBackupFile(driveToken);
      const { blob } = await exportEncryptedBackup(passphrase);
      const uploaded = await client.uploadEncryptedBackup(
        driveToken,
        blob,
        existing?.fileId ?? null
      );
      await updateSyncMetadata({
        provider: 'google_drive',
        last_synced_at: new Date().toISOString(),
        remote_file_id: uploaded.fileId,
      });
      setStatusMessage(
        `Backup terenkripsi tersimpan ke appDataFolder (${uploaded.fileId}).`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal unggah ke Drive.');
    }
  }

  async function handleDrivePullReplace() {
    if (!driveToken || !passphrase) {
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
      const res = await restoreEncryptedBackup(blob, passphrase);
      await updateSyncMetadata({
        provider: 'google_drive',
        last_synced_at: new Date().toISOString(),
        remote_file_id: existing.fileId,
      });
      setStatusMessage(
        `Data lokal diganti atomik (${res.restored.transactions.length} transaksi dipulihkan; ${res.preRestoreFallback.transactions.length} transaksi lama dicadangkan di memori).`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal pulihkan dari Drive.');
    }
  }

  async function handleSyncRules() {
    try {
      const res = await syncRemoteRules(RULES_JSON_URL);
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
            value={quotaDraft}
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
            Status Listener Android
          </Text>
          <Text style={styles.muted}>
            {androidBridge?.isSupported
              ? `Izin akses: ${androidBridge.isAccessEnabled ? 'Aktif' : 'Nonaktif'} • Service: ${androidBridge.isListenerConnected ? 'Terhubung' : 'Terputus'}`
              : 'Mode Web/Desktop — penangkapan notifikasi berjalan otomatis di aplikasi Android.'}
          </Text>
          {androidBridge?.isSupported ? (
            <View style={styles.row}>
              <Pressable
                onPress={() => void androidBridge.requestRebindListener()}
                style={styles.pill}
              >
                <Text style={styles.pillText}>Sambung Ulang</Text>
              </Pressable>
              <Pressable
                onPress={() => void androidBridge.openNotificationAccessSettings()}
                style={styles.pill}
              >
                <Text style={styles.pillText}>Notification Access</Text>
              </Pressable>
            </View>
          ) : null}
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
          {syncMetadata?.last_synced_at ? (
            <Text style={styles.muted}>
              {`Terakhir sinkron (${syncMetadata.provider ?? 'local'}): ${syncMetadata.last_synced_at}`}
            </Text>
          ) : null}
          <TextInput
            value={passphrase}
            onChangeText={setPassphrase}
            secureTextEntry
            placeholder="Passphrase enkripsi"
            style={styles.input}
          />
          <View style={styles.row}>
            <Pressable
              onPress={() => void handleExportBackup()}
              style={styles.pill}
            >
              <Text style={styles.pillText}>Ekspor .frugalcial</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleRestoreLocalBackup()}
              style={styles.pill}
            >
              <Text style={styles.pillText}>Pulihkan .frugalcial</Text>
            </Pressable>
          </View>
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
