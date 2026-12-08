import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  type SwitchProps,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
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
  loadLatestPreRestoreBlob,
  savePreRestoreEncryptedBlob,
  type PreRestoreBackupMeta,
} from '../../src/backup/preRestoreStore';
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
import { COLORS, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../../src/ui/theme';

const RULES_JSON_URL =
  'https://raw.githubusercontent.com/frugalcial/frugalcial-rules/main/rules.v1.json';
const SAWERIA_URL = 'https://saweria.co/frugalcial';
const KOFI_URL = 'https://ko-fi.com/frugalcial';
const GITHUB_ISSUES_URL = 'https://github.com/frugalcial/frugalcial/issues/new';
const OAUTH_STATE_STORAGE_KEY = 'frugalcial_oauth_state';
const WEB_ACTIVE_THUMB_PROP = {
  activeThumbColor: COLORS.pineDeep,
} as Partial<SwitchProps>;

const ROLLOVER_OPTIONS: readonly {
  readonly mode: RolloverPolicy;
  readonly label: string;
}[] = [
  { mode: 'save', label: 'Simpan ke Safe Savings' },
  { mode: 'accumulate', label: 'Akumulasi' },
  { mode: 'ask', label: 'Tanya Tiap Hari' },
] as const;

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
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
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
  const [showAdvancedCloud, setShowAdvancedCloud] = useState(false);
  const [latestPreRestore, setLatestPreRestore] =
    useState<PreRestoreBackupMeta | null>(null);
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
    void loadLatestPreRestoreBlob().then((found) => {
      if (found) {
        setLatestPreRestore(found.meta);
      }
    });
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
        setStatusMessage(
          'Verifikasi state OAuth gagal. Ulangi koneksi Google Drive.'
        );
        return;
      }
      setDriveToken(parsed.accessToken);
      setShowAdvancedCloud(true);
      setStatusMessage(
        'Sesi Google Drive aktif. Pilih Unggah atau Pulihkan dari Cloud.'
      );
    };

    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      window.location.hash
    ) {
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
  const quotaDraftNum = Number(quotaDraft.replace(/\D/g, '')) || 0;
  const formattedQuotaDraft =
    quotaDraft === ''
      ? ''
      : quotaDraft === '0'
      ? '0'
      : String(quotaDraftNum).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  async function handleSaveQuota() {
    const val = Number(quotaDraft.replace(/\D/g, ''));
    try {
      const valid = parseIdrAmount(val);
      await setBaseQuota(valid);
      setStatusMessage(`Kuota harian diperbarui ke ${formatIdr(valid)}.`);
    } catch {
      setStatusMessage('Masukkan kuota harian lebih dari Rp0.');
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
      setStatusMessage(
        err instanceof Error ? err.message : 'Gagal ekspor backup.'
      );
    }
  }

  async function handleRestoreLocalBackup() {
    if (!passphrase) {
      setStatusMessage(
        'Masukkan passphrase sebelum memulihkan file .frugalcial.'
      );
      return;
    }
    try {
      const bytes = await pickBackupFile();
      if (!bytes) {
        setStatusMessage('Pemulihan lokal dibatalkan atau file tidak tersedia.');
        return;
      }
      const res = await restoreEncryptedBackup(bytes, passphrase);
      const fallbackName = `pre-restore-${toLocalDate(new Date())}-${Date.now()}.frugalcial`;
      const savedPre = await savePreRestoreEncryptedBlob(
        res.preRestoreEncryptedBlob,
        fallbackName
      );
      if (savedPre) {
        setLatestPreRestore(savedPre);
      }
      setStatusMessage(
        `Dipulihkan (${res.restored.transactions.length} transaksi). Cadangan pra-restore terenkripsi disimpan (${savedPre?.filename ?? fallbackName}).`
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Gagal memulihkan file.'
      );
    }
  }

  async function handleStartDriveOAuth() {
    if (!driveClientId.trim()) {
      setStatusMessage(
        'Masukkan Google OAuth Client ID Anda terlebih dulu.'
      );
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
      setStatusMessage(
        'Pastikan sesi Google Drive aktif dan passphrase terisi.'
      );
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
        `Backup terenkripsi tersimpan ke Google Drive (${uploaded.fileId}).`
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Gagal unggah ke Google Drive.'
      );
    }
  }

  async function handleDrivePullReplace() {
    if (!driveToken || !passphrase) {
      setStatusMessage(
        'Pastikan sesi Google Drive aktif dan passphrase terisi.'
      );
      return;
    }
    try {
      const client = createDriveSyncClient();
      const existing = await client.findLatestBackupFile(driveToken);
      if (!existing) {
        setStatusMessage('Belum ada backup terenkripsi di Google Drive Anda.');
        return;
      }
      const blob = await client.downloadEncryptedBackup(
        driveToken,
        existing.fileId
      );
      const res = await restoreEncryptedBackup(blob, passphrase);
      const fallbackName = `pre-restore-${toLocalDate(new Date())}-${Date.now()}.frugalcial`;
      const savedPre = await savePreRestoreEncryptedBlob(
        res.preRestoreEncryptedBlob,
        fallbackName
      );
      if (savedPre) {
        setLatestPreRestore(savedPre);
      }
      await updateSyncMetadata({
        provider: 'google_drive',
        last_synced_at: new Date().toISOString(),
        remote_file_id: existing.fileId,
      });
      setStatusMessage(
        `Data lokal diganti atomik (${res.restored.transactions.length} transaksi dipulihkan; cadangan pra-restore disimpan ke ${savedPre?.filename ?? fallbackName}).`
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Gagal pulihkan dari Google Drive.'
      );
    }
  }

  async function handleRestorePreRestoreFallback() {
    if (!passphrase) {
      setStatusMessage(
        'Masukkan passphrase yang digunakan saat restore untuk membuka cadangan sebelumnya.'
      );
      return;
    }
    try {
      const latest = await loadLatestPreRestoreBlob();
      if (!latest) {
        setStatusMessage('Cadangan pra-restore tidak ditemukan.');
        return;
      }
      const res = await restoreEncryptedBackup(latest.blob, passphrase);
      setStatusMessage(
        `Cadangan pra-restore dipulihkan (${res.restored.transactions.length} transaksi).`
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memulihkan cadangan pra-restore.'
      );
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
      setStatusMessage(
        err instanceof Error ? err.message : 'Gagal memperbarui aturan bank.'
      );
    }
  }

  return (
    <ScrollView
      testID="settings-scroll"
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: Math.max(SPACING.lg, insets.top + SPACING.sm),
          paddingBottom: Math.max(112, 96 + insets.bottom),
        },
      ]}
    >
      <View style={styles.column}>
        <Text
          style={[
            styles.screenTitle,
            { fontSize: scaledFont(22, effectiveScale) },
          ]}
        >
          Setelan
        </Text>

        <View style={styles.card}>
          <Text
            style={[
              styles.cardTitle,
              { fontSize: scaledFont(15, effectiveScale) },
            ]}
          >
            Kuota & Rollover
          </Text>
          <View style={styles.inputWell}>
            <Text style={styles.inputPrefix}>Rp</Text>
            <TextInput
              value={formattedQuotaDraft}
              onChangeText={(t) => setQuotaDraft(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
              placeholder="100.000"
              placeholderTextColor={COLORS.inkSecondary}
              style={[styles.quotaInput, TABULAR_NUMS]}
              accessibilityLabel="Kuota harian dasar IDR"
            />
          </View>
          <Pressable
            onPress={() => void handleSaveQuota()}
            style={styles.primaryBtn}
            accessibilityRole="button"
          >
            <Text style={styles.primaryBtnText}>Simpan Kuota Dasar</Text>
          </Pressable>

          <Text style={styles.sectionSubLabel}>
            Aturan Sisa Kuota Tengah Malam
          </Text>
          <View style={styles.row}>
            {ROLLOVER_OPTIONS.map(({ mode, label }) => {
              const active = settings.rollover_mode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => void updateSettings({ rollover_mode: mode })}
                  style={[styles.pill, active && styles.pillActive]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[styles.pillText, active && styles.pillTextActive]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <Text
            style={[
              styles.cardTitle,
              { fontSize: scaledFont(15, effectiveScale) },
            ]}
          >
            Status Listener Android
          </Text>
          <Text style={styles.muted}>
            {androidBridge?.isSupported
              ? `Izin akses: ${androidBridge.isAccessEnabled ? 'Aktif' : 'Nonaktif'} • Layanan: ${androidBridge.isListenerConnected ? 'Terhubung' : 'Terputus'}`
              : 'Mode Web/Desktop — penangkapan notifikasi berjalan otomatis di aplikasi Android.'}
          </Text>
          {androidBridge?.isSupported ? (
            <View style={styles.row}>
              <Pressable
                onPress={() => void androidBridge.requestRebindListener()}
                style={styles.pill}
                accessibilityRole="button"
              >
                <Text style={styles.pillText}>Sambung Ulang</Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  void androidBridge.openNotificationAccessSettings()
                }
                style={styles.pill}
                accessibilityRole="button"
              >
                <Text style={styles.pillText}>Notification Access</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text
            style={[
              styles.cardTitle,
              { fontSize: scaledFont(15, effectiveScale) },
            ]}
          >
            Penangkapan Notifikasi & Privasi
          </Text>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>
              Potong kuota otomatis dari notifikasi terverifikasi
            </Text>
            <Switch
              testID="auto-deduct-switch"
              accessibilityLabel="Potong kuota otomatis dari notifikasi terverifikasi"
              value={settings.auto_log_high_confidence}
              onValueChange={(v) =>
                void updateSettings({ auto_log_high_confidence: v })
              }
              trackColor={{
                false: COLORS.borderSage,
                true: COLORS.matchaBright,
              }}
              thumbColor={
                settings.auto_log_high_confidence
                  ? COLORS.pineDeep
                  : COLORS.surfaceWhite
              }
              {...WEB_ACTIVE_THUMB_PROP}
            />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>
              Simpan teks asli notifikasi lokal
            </Text>
            <Switch
              accessibilityLabel="Simpan teks asli notifikasi lokal"
              value={settings.store_raw_payload}
              onValueChange={(v) =>
                void updateSettings({ store_raw_payload: v })
              }
              trackColor={{
                false: COLORS.borderSage,
                true: COLORS.matchaBright,
              }}
              thumbColor={
                settings.store_raw_payload
                  ? COLORS.pineDeep
                  : COLORS.surfaceWhite
              }
              {...WEB_ACTIVE_THUMB_PROP}
            />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>
              Peringatan batas 20% & Overbudget
            </Text>
            <Switch
              accessibilityLabel="Peringatan batas 20% dan Overbudget"
              value={settings.alerts_enabled}
              onValueChange={(v) => void updateSettings({ alerts_enabled: v })}
              trackColor={{
                false: COLORS.borderSage,
                true: COLORS.matchaBright,
              }}
              thumbColor={
                settings.alerts_enabled ? COLORS.pineDeep : COLORS.surfaceWhite
              }
              {...WEB_ACTIVE_THUMB_PROP}
            />
          </View>
          <Pressable
            onPress={() => void handleSyncRules()}
            style={styles.secondaryBtn}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryBtnText}>
              Perbarui Aturan Parser Bank
            </Text>
          </Pressable>

          {mutedPackages.length > 0 ? (
            <View style={styles.mutedList}>
              <Text style={styles.muted}>Aplikasi dibisukan:</Text>
              {mutedPackages.map((m) => (
                <Pressable
                  key={m.package_name}
                  onPress={() => void unmutePackage(m.package_name)}
                  style={styles.mutedItem}
                  accessibilityRole="button"
                >
                  <Text style={styles.switchLabel}>{m.package_name}</Text>
                  <Text style={styles.linkText}>Aktifkan lagi</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text
            style={[
              styles.cardTitle,
              { fontSize: scaledFont(15, effectiveScale) },
            ]}
          >
            Tampilan & Aksesibilitas
          </Text>
          <View style={styles.row}>
            {(['normal', 'large', 'xlarge'] as readonly FontScaleMode[]).map(
              (scaleMode) => {
                const active = settings.font_scale === scaleMode;
                return (
                  <Pressable
                    key={scaleMode}
                    onPress={() =>
                      void updateSettings({ font_scale: scaleMode })
                    }
                    style={[styles.pill, active && styles.pillActive]}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[styles.pillText, active && styles.pillTextActive]}
                    >
                      {scaleMode === 'normal'
                        ? '1.0x'
                        : scaleMode === 'large'
                        ? '1.2x'
                        : '1.35x'}
                    </Text>
                  </Pressable>
                );
              }
            )}
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Mode Ringkas</Text>
            <Switch
              accessibilityLabel="Mode Ringkas"
              value={settings.compact_mode}
              onValueChange={(v) => void updateSettings({ compact_mode: v })}
              trackColor={{
                false: COLORS.borderSage,
                true: COLORS.matchaBright,
              }}
              thumbColor={
                settings.compact_mode ? COLORS.pineDeep : COLORS.surfaceWhite
              }
              {...WEB_ACTIVE_THUMB_PROP}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Text
            style={[
              styles.cardTitle,
              { fontSize: scaledFont(15, effectiveScale) },
            ]}
          >
            Backup Terenkripsi (.frugalcial)
          </Text>
          <Text style={styles.muted}>
            Enkripsi lokal di perangkat: jika passphrase hilang, data tidak dapat
            dipulihkan.
          </Text>
          {syncMetadata?.last_synced_at ? (
            <Text style={styles.muted}>
              {`Terakhir sinkron (${syncMetadata.provider ?? 'lokal'}): ${syncMetadata.last_synced_at}`}
            </Text>
          ) : null}
          <TextInput
            value={passphrase}
            onChangeText={setPassphrase}
            secureTextEntry
            placeholder="Passphrase enkripsi"
            placeholderTextColor={COLORS.inkSecondary}
            style={styles.input}
          />
          <View style={styles.row}>
            <Pressable
              onPress={() => void handleExportBackup()}
              style={styles.pill}
              accessibilityRole="button"
            >
              <Text style={styles.pillText}>Ekspor .frugalcial</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleRestoreLocalBackup()}
              style={styles.pill}
              accessibilityRole="button"
            >
              <Text style={styles.pillText}>Pulihkan .frugalcial</Text>
            </Pressable>
          </View>
          {latestPreRestore ? (
            <Pressable
              testID="restore-pre-backup-btn"
              onPress={() => void handleRestorePreRestoreFallback()}
              style={styles.secondaryBtn}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryBtnText}>
                Pulihkan Cadangan Sebelumnya
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            testID="advanced-cloud-toggle"
            onPress={() => setShowAdvancedCloud((v) => !v)}
            style={styles.secondaryBtn}
            accessibilityRole="button"
            accessibilityState={{ expanded: showAdvancedCloud }}
          >
            <Text style={styles.secondaryBtnText}>
              Sinkronisasi Cloud Lanjutan (Eksperimental)
            </Text>
            {showAdvancedCloud ? (
              <ChevronUp size={16} strokeWidth={2} color={COLORS.pineDeep} />
            ) : (
              <ChevronDown size={16} strokeWidth={2} color={COLORS.pineDeep} />
            )}
          </Pressable>

          {showAdvancedCloud ? (
            <>
              <TextInput
                value={driveClientId}
                onChangeText={setDriveClientId}
                placeholder="Google OAuth Client ID (opsional)"
                placeholderTextColor={COLORS.inkSecondary}
                style={styles.input}
              />
              <View style={styles.row}>
                <Pressable
                  onPress={() => void handleStartDriveOAuth()}
                  style={styles.pill}
                  accessibilityRole="button"
                >
                  <Text style={styles.pillText}>Hubungkan Google Drive</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleDrivePush()}
                  style={styles.pill}
                  accessibilityRole="button"
                >
                  <Text style={styles.pillText}>Unggah (Simpan Lokal)</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleDrivePullReplace()}
                  style={styles.pill}
                  accessibilityRole="button"
                >
                  <Text style={styles.pillText}>Pulihkan (Ganti Lokal)</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text
            style={[
              styles.cardTitle,
              { fontSize: scaledFont(15, effectiveScale) },
            ]}
          >
            Dukungan & Masukan
          </Text>
          <View style={styles.row}>
            <Pressable
              onPress={() => void Linking.openURL(SAWERIA_URL)}
              style={styles.pill}
              accessibilityRole="button"
            >
              <Text style={styles.pillText}>Saweria</Text>
            </Pressable>
            <Pressable
              onPress={() => void Linking.openURL(KOFI_URL)}
              style={styles.pill}
              accessibilityRole="button"
            >
              <Text style={styles.pillText}>Ko-fi</Text>
            </Pressable>
            <Pressable
              onPress={() => void Linking.openURL(GITHUB_ISSUES_URL)}
              style={styles.pill}
              accessibilityRole="button"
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
    backgroundColor: COLORS.sageCanvas,
  },
  container: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 112,
    backgroundColor: COLORS.sageCanvas,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 760,
    gap: SPACING.lg,
  },
  screenTitle: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
    letterSpacing: -0.3,
  },
  card: {
    backgroundColor: COLORS.surfaceWhite,
    borderColor: COLORS.borderSage,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  cardTitle: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
  },
  inputWell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.md,
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.sageCanvas,
  },
  inputPrefix: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 15,
    color: COLORS.inkSecondary,
  },
  quotaInput: {
    flex: 1,
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    color: COLORS.pineDeep,
    fontFamily: FONTS.bodyBold,
    fontSize: 17,
  },
  sectionSubLabel: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkSecondary,
    fontSize: 12,
    marginTop: SPACING.xs,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.md,
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    paddingHorizontal: SPACING.md,
    color: COLORS.inkPrimary,
    backgroundColor: COLORS.sageCanvas,
    fontFamily: FONTS.bodyMedium,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  pill: {
    flexGrow: 1,
    minWidth: 76,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  pillActive: {
    backgroundColor: COLORS.pineDeep,
    borderColor: COLORS.pineDeep,
  },
  pillText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
    fontSize: 13,
    textAlign: 'center',
  },
  pillTextActive: {
    color: COLORS.inkOnDark,
  },
  switchRow: {
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  switchLabel: {
    flex: 1,
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkPrimary,
    fontSize: 14,
  },
  primaryBtn: {
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  primaryBtnText: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkOnDark,
    fontSize: 13,
  },
  secondaryBtn: {
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceMuted,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  secondaryBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
    fontSize: 13,
    textAlign: 'center',
    flexShrink: 1,
  },
  muted: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    fontSize: 13,
    lineHeight: 19,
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
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.stateNormalText,
  },
  statusBox: {
    backgroundColor: COLORS.matchaSoft,
    borderColor: COLORS.matchaEdge,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  statusText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateNormalText,
    fontSize: 13,
  },
});
