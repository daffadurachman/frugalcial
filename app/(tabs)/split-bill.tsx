import React, { useContext, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import {
  Calculator,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react-native';
import { SettlementResultView } from '../../src/components/splitBill/SettlementResultView';
import { ParticipantAvatar } from '../../src/components/splitBill/ParticipantAvatar';
import { SplitBillHistoryList } from '../../src/components/splitBill/SplitBillHistoryList';
import { SplitBillImageViewerModal } from '../../src/components/splitBill/SplitBillImageViewerModal';
import { SplitBillTransactionModal } from '../../src/components/splitBill/SplitBillTransactionModal';
import type { ImagePickResult } from '../../src/components/splitBill/imageAttachment';
import { formatIdr } from '../../src/domain/idr';
import type {
  CompletedSplitBillSession,
  SettlementResult,
  SplitBillTransaction,
} from '../../src/splitBill/types';
import { computeEffectiveFontScale, MIN_TOUCH_TARGET, scaledFont } from '../../src/ui/accessibility';
import { useLedger } from '../../src/ui/LedgerProvider';
import { useSplitBill } from '../../src/ui/SplitBillProvider';
import {
  COLORS,
  FONTS,
  RADIUS,
  SPACING,
  TABULAR_NUMS,
} from '../../src/ui/theme';

type SplitBillTab = 'active' | 'history';
type ActiveViewMode = 'edit' | 'result';

export interface SplitBillScreenProps {
  readonly onPickImage?: (options: {
    readonly capture: boolean;
  }) => Promise<ImagePickResult>;
}

export default function SplitBillScreen({
  onPickImage,
}: SplitBillScreenProps = {}) {
  const { width, fontScale: osScale } = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const { settings } = useLedger();
  const {
    isReady,
    initError,
    draft,
    history,
    updateSessionName,
    addParticipant,
    removeParticipant,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    previewSettlement,
    completeAndSaveSession,
    startNewSession,
    deleteHistorySession,
  } = useSplitBill();

  const fontScale = computeEffectiveFontScale(
    osScale,
    settings?.font_scale ?? 'normal'
  );
  const isWide = width >= 768;

  const [activeTab, setActiveTab] = useState<SplitBillTab>('active');
  const [activeViewMode, setActiveViewMode] = useState<ActiveViewMode>('edit');
  const [participantDraft, setParticipantDraft] = useState('');
  const [participantError, setParticipantError] = useState<string | null>(null);
  const [participantNotice, setParticipantNotice] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [txModalVisible, setTxModalVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<SplitBillTransaction | null>(null);
  const [viewingTxImage, setViewingTxImage] = useState<{
    readonly uri: string;
    readonly name: string;
    readonly amount: number;
  } | null>(null);
  const [settlementPreview, setSettlementPreview] =
    useState<SettlementResult | null>(null);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(
    null
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const participantById = useMemo(
    () => new Map(draft.participants.map((p) => [p.id, p])),
    [draft.participants]
  );

  const totalSessionExpense = useMemo(
    () => draft.transactions.reduce((sum, tx) => sum + tx.amount, 0),
    [draft.transactions]
  );

  const selectedHistory: CompletedSplitBillSession | null = useMemo(() => {
    if (!selectedHistoryId) return null;
    return history.find((h) => h.id === selectedHistoryId) ?? null;
  }, [history, selectedHistoryId]);

  async function handleAddParticipant() {
    setParticipantError(null);
    setParticipantNotice(null);
    setSessionError(null);
    const res = await addParticipant(participantDraft);
    if (!res.ok) {
      setParticipantError(res.error ?? 'Gagal menambahkan peserta.');
      return;
    }
    setParticipantDraft('');
    if (res.skippedDuplicates && res.skippedDuplicates.length > 0) {
      setParticipantNotice(
        `Ditambahkan ${res.addedCount ?? 1} peserta. Duplikat dilewati: ${res.skippedDuplicates.join(', ')}.`
      );
    }
  }

  async function handleRemoveParticipant(id: string) {
    setParticipantError(null);
    setParticipantNotice(null);
    setSessionError(null);
    const res = await removeParticipant(id);
    if (!res.ok) {
      setParticipantError(res.error ?? 'Gagal menghapus peserta.');
    }
  }

  function handleOpenAddTx() {
    setSessionError(null);
    if (draft.participants.length < 2) {
      setSessionError(
        'Tambahkan minimal 2 peserta terlebih dahulu sebelum mencatat transaksi.'
      );
      return;
    }
    setEditingTx(null);
    setTxModalVisible(true);
  }

  function handleOpenEditTx(tx: SplitBillTransaction) {
    setSessionError(null);
    setEditingTx(tx);
    setTxModalVisible(true);
  }

  function handleCalculateSettlement() {
    setSessionError(null);
    const preview = previewSettlement();
    if (!preview.ok) {
      setSessionError(preview.error);
      return;
    }
    setSettlementPreview(preview.result);
    setActiveViewMode('result');
  }

  async function handleFinishAndSave() {
    setSessionError(null);
    setFinishing(true);
    try {
      const res = await completeAndSaveSession();
      if (!res.ok || !res.session) {
        setSessionError(res.error ?? 'Gagal menyimpan sesi split bill.');
        setFinishing(false);
        return;
      }
      setSettlementPreview(null);
      setActiveViewMode('edit');
      setActiveTab('history');
      setSelectedHistoryId(res.session.id);
      setSavedNotice('Sesi split bill selesai dan tersimpan ke Riwayat.');
    } finally {
      setFinishing(false);
    }
  }

  async function handleConfirmResetSession() {
    setConfirmReset(false);
    setParticipantDraft('');
    setParticipantError(null);
    setParticipantNotice(null);
    setSessionError(null);
    setSettlementPreview(null);
    setActiveViewMode('edit');
    await startNewSession();
  }

  const scrollBottomPadding = isWide
    ? SPACING.xxxl
    : Math.max(110, insets.bottom + 96);

  if (!isReady) {
    return (
      <View style={styles.centerState}>
        <Text style={[styles.loadingText, { fontSize: scaledFont(14, fontScale) }]}>
          {initError ?? 'Menyiapkan Split Bill...'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView
        testID="split-bill-scroll"
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(SPACING.xl, insets.top + SPACING.md),
            paddingBottom: scrollBottomPadding,
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.shellContainer, isWide && styles.shellWide]}>
          <View style={[styles.headerBlock, isWide && styles.headerBlockWide]}>
            <View style={styles.headerTitleRow}>
              <View style={styles.headerIconBadge}>
                <Receipt size={22} strokeWidth={2} color={COLORS.matchaBright} />
              </View>
              <View style={styles.headerTextCol}>
                <Text
                  style={[
                    styles.pageTitle,
                    { fontSize: scaledFont(26, fontScale) },
                  ]}
                >
                  Split Bill
                </Text>
                <Text
                  style={[
                    styles.pageSubtitle,
                    { fontSize: scaledFont(13, fontScale) },
                  ]}
                >
                  Hitung patungan grup dengan pembagian akurat & transfer minimal
                </Text>
              </View>
            </View>

            <View style={styles.isolatedPill}>
              <View style={styles.isolatedDot} />
              <Text
                style={[
                  styles.isolatedPillText,
                  { fontSize: scaledFont(11, fontScale) },
                ]}
              >
                Terpisah dari kuota harian pribadi
              </Text>
            </View>
          </View>

          <View style={styles.tabSwitcher} accessibilityRole="tablist">
            <Pressable
              testID="sb-tab-active"
              onPress={() => {
                setActiveTab('active');
                setSavedNotice(null);
              }}
              style={[
                styles.tabBtn,
                activeTab === 'active' && styles.tabBtnActive,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'active' }}
            >
              <Text
                style={[
                  styles.tabBtnText,
                  activeTab === 'active' && styles.tabBtnTextActive,
                  { fontSize: scaledFont(13, fontScale) },
                ]}
              >
                Sesi Aktif
              </Text>
            </Pressable>

            <Pressable
              testID="sb-tab-history"
              onPress={() => {
                setActiveTab('history');
                setSelectedHistoryId(null);
                setSavedNotice(null);
              }}
              style={[
                styles.tabBtn,
                activeTab === 'history' && styles.tabBtnActive,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'history' }}
            >
              <Text
                style={[
                  styles.tabBtnText,
                  activeTab === 'history' && styles.tabBtnTextActive,
                  { fontSize: scaledFont(13, fontScale) },
                ]}
              >
                Riwayat ({history.length})
              </Text>
            </Pressable>
          </View>

          {savedNotice ? (
            <View testID="sb-saved-notice" style={styles.savedBanner}>
              <CheckCircle2 size={18} color={COLORS.stateNormalText} />
              <Text
                style={[
                  styles.savedBannerText,
                  { fontSize: scaledFont(13, fontScale) },
                ]}
              >
                {savedNotice}
              </Text>
            </View>
          ) : null}

          {activeTab === 'active' ? (
            activeViewMode === 'result' && settlementPreview ? (
              <SettlementResultView
                settlement={settlementPreview}
                participants={draft.participants}
                transactions={draft.transactions}
                readOnly={false}
                fontScale={fontScale}
                onBack={() => setActiveViewMode('edit')}
                onFinishAndSave={() => void handleFinishAndSave()}
                saving={finishing}
              />
            ) : (
              <View testID="sb-single-column-workspace" style={styles.workspaceGrid}>
                <View style={styles.column}>
                  <View style={styles.sessionCard}>
                    <View style={styles.cardHeaderRow}>
                      <View style={styles.cardTitleGroup}>
                        <View style={styles.sectionAccentIcon}>
                          <Users size={15} strokeWidth={2} color={COLORS.pineDeep} />
                        </View>
                        <Text
                          style={[
                            styles.cardTitle,
                            { fontSize: scaledFont(16, fontScale) },
                          ]}
                        >
                          Sesi & Peserta
                        </Text>
                      </View>

                      {draft.name.trim() ||
                      draft.participants.length > 0 ||
                      draft.transactions.length > 0 ? (
                        confirmReset ? (
                          <View style={styles.confirmResetRow}>
                            <Pressable
                              testID="sb-confirm-reset-btn"
                              onPress={() => void handleConfirmResetSession()}
                              style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                                styles.confirmResetBtn,
                                (hovered || pressed) && styles.confirmResetBtnHover,
                              ]}
                              accessibilityRole="button"
                            >
                              <Text style={styles.confirmResetText}>Ya, Reset</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => setConfirmReset(false)}
                              style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                                styles.cancelResetBtn,
                                (hovered || pressed) && styles.subtleHover,
                              ]}
                              accessibilityRole="button"
                            >
                              <Text style={styles.cancelResetText}>Batal</Text>
                            </Pressable>
                          </View>
                        ) : (
                          <Pressable
                            testID="sb-reset-session-btn"
                            onPress={() => setConfirmReset(true)}
                            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                              styles.resetTriggerBtn,
                              (hovered || pressed) && styles.subtleHover,
                            ]}
                            accessibilityRole="button"
                          >
                            <RotateCcw size={14} color={COLORS.inkSecondary} />
                            <Text style={styles.resetTriggerText}>Sesi Baru</Text>
                          </Pressable>
                        )
                      ) : null}
                    </View>

                    <View style={styles.sessionNameBlock}>
                      <Text
                        style={[
                          styles.fieldLabel,
                          { fontSize: scaledFont(12, fontScale) },
                        ]}
                      >
                        Nama Sesi
                      </Text>
                      <TextInput
                        testID="sb-session-name-input"
                        value={draft.name}
                        onChangeText={(text) => {
                          setSessionError(null);
                          void updateSessionName(text);
                        }}
                        placeholder="Contoh: Makan Malam Kemang"
                        placeholderTextColor={COLORS.neutral}
                        style={[
                          styles.input,
                          styles.inputOnWhite,
                          { fontSize: scaledFont(14, fontScale) },
                        ]}
                      />
                    </View>

                    <View style={styles.participantBlock}>
                      <View style={styles.fieldLabelRow}>
                        <Text
                          style={[
                            styles.fieldLabel,
                            { fontSize: scaledFont(12, fontScale) },
                          ]}
                        >
                          Tambah Peserta ({draft.participants.length})
                        </Text>
                        <Text
                          style={[
                            styles.fieldHelper,
                            { fontSize: scaledFont(11, fontScale) },
                          ]}
                        >
                          Pisahkan koma untuk tambah banyak
                        </Text>
                      </View>
                      <View style={styles.addParticipantRow}>
                        <TextInput
                          testID="sb-participant-name-input"
                          value={participantDraft}
                          onChangeText={(text) => {
                            setParticipantDraft(text);
                            setParticipantError(null);
                            setParticipantNotice(null);
                          }}
                          onSubmitEditing={() => void handleAddParticipant()}
                          placeholder="Nama peserta (pisahkan koma, mis. daffa, hanif, yaya)"
                          placeholderTextColor={COLORS.neutral}
                          style={[
                            styles.input,
                            styles.inputOnWhite,
                            styles.addParticipantInput,
                            { fontSize: scaledFont(14, fontScale) },
                          ]}
                        />
                        <Pressable
                          testID="sb-add-participant-btn"
                          onPress={() => void handleAddParticipant()}
                          style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                            styles.addParticipantBtn,
                            (hovered || pressed) && styles.primaryBtnHover,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel="Tambah peserta"
                        >
                          <UserPlus size={16} color={COLORS.inkOnDark} />
                          <Text
                            style={[
                              styles.addParticipantBtnText,
                              { fontSize: scaledFont(13, fontScale) },
                            ]}
                          >
                            Tambah
                          </Text>
                        </Pressable>
                      </View>

                      {participantError ? (
                        <View testID="sb-participant-error" style={styles.errorBox}>
                          <Text
                            style={[
                              styles.errorText,
                              { fontSize: scaledFont(12, fontScale) },
                            ]}
                          >
                            {participantError}
                          </Text>
                        </View>
                      ) : null}

                      {participantNotice ? (
                        <View testID="sb-participant-notice" style={styles.noticeBox}>
                          <Text
                            style={[
                              styles.noticeText,
                              { fontSize: scaledFont(12, fontScale) },
                            ]}
                          >
                            {participantNotice}
                          </Text>
                        </View>
                      ) : null}

                      {draft.participants.length === 0 ? (
                        <Text
                          style={[
                            styles.emptyHint,
                            { fontSize: scaledFont(12, fontScale) },
                          ]}
                        >
                          Belum ada peserta. Tambahkan minimal 2 peserta unik untuk mulai.
                        </Text>
                      ) : (
                        <View style={styles.participantChipWrap}>
                          {draft.participants.map((p, idx) => {
                            return (
                              <View key={p.id} style={styles.participantChip}>
                                <ParticipantAvatar
                                  name={p.name}
                                  participantIndex={idx}
                                />
                                <Text
                                  style={[
                                    styles.participantChipText,
                                    { fontSize: scaledFont(13, fontScale) },
                                  ]}
                                >
                                  {p.name}
                                </Text>
                                <Pressable
                                  testID={`sb-remove-participant-${p.name}`}
                                  onPress={() => void handleRemoveParticipant(p.id)}
                                  style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                                    styles.removeChipBtn,
                                    (hovered || pressed) && styles.removeChipBtnHover,
                                  ]}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Hapus peserta ${p.name}`}
                                >
                                  <X size={13} color={COLORS.inkSecondary} />
                                </Pressable>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                <View style={styles.column}>
                  <View style={styles.card}>
                    <View style={styles.cardHeaderRow}>
                      <View style={styles.cardTitleGroup}>
                        <View style={styles.sectionAccentIcon}>
                          <Receipt size={15} strokeWidth={2} color={COLORS.pineDeep} />
                        </View>
                        <Text
                          style={[
                            styles.cardTitle,
                            { fontSize: scaledFont(16, fontScale) },
                          ]}
                        >
                          Transaksi & Ringkasan
                        </Text>
                      </View>

                      <Pressable
                        testID="sb-add-tx-btn"
                        onPress={handleOpenAddTx}
                        style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                          styles.addTxBtn,
                          (hovered || pressed) && styles.addTxBtnHover,
                        ]}
                        accessibilityRole="button"
                      >
                        <Plus size={16} strokeWidth={2.2} color={COLORS.pineDeep} />
                        <Text
                          style={[
                            styles.addTxBtnText,
                            { fontSize: scaledFont(13, fontScale) },
                          ]}
                        >
                          Tambah Transaksi
                        </Text>
                      </Pressable>
                    </View>

                    <View style={[styles.summaryGrid, isWide && styles.summaryGridWide]}>
                      <View style={styles.summaryHeroTile}>
                        <View style={styles.summaryTileLabelRow}>
                          <Wallet size={14} strokeWidth={2} color={COLORS.matchaBright} />
                          <Text
                            style={[
                              styles.summaryHeroLabel,
                              { fontSize: scaledFont(12, fontScale) },
                            ]}
                          >
                            Total Sesi
                          </Text>
                        </View>
                        <Text
                          testID="sb-total-expense"
                          style={[
                            styles.summaryHeroValue,
                            TABULAR_NUMS,
                            { fontSize: scaledFont(24, fontScale) },
                          ]}
                        >
                          {formatIdr(totalSessionExpense)}
                        </Text>
                      </View>

                      <View style={styles.summarySubRow}>
                        <View style={styles.summarySubTile}>
                          <View style={styles.summaryTileLabelRow}>
                            <Receipt size={13} strokeWidth={2} color={COLORS.secondary} />
                            <Text
                              style={[
                                styles.summaryLabel,
                                { fontSize: scaledFont(11, fontScale) },
                              ]}
                            >
                              Transaksi
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.summaryValue,
                              TABULAR_NUMS,
                              { fontSize: scaledFont(20, fontScale) },
                            ]}
                          >
                            {draft.transactions.length}
                          </Text>
                        </View>

                        <View style={styles.summarySubTile}>
                          <View style={styles.summaryTileLabelRow}>
                            <Users size={13} strokeWidth={2} color={COLORS.secondary} />
                            <Text
                              style={[
                                styles.summaryLabel,
                                { fontSize: scaledFont(11, fontScale) },
                              ]}
                            >
                              Peserta
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.summaryValue,
                              TABULAR_NUMS,
                              { fontSize: scaledFont(20, fontScale) },
                            ]}
                          >
                            {draft.participants.length}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {draft.transactions.length === 0 ? (
                      <View testID="sb-tx-empty" style={styles.emptyTxBox}>
                        <View style={styles.emptyTxIcon}>
                          <Receipt size={20} strokeWidth={1.8} color={COLORS.secondary} />
                        </View>
                        <Text
                          style={[
                            styles.emptyHint,
                            styles.emptyHintCentered,
                            { fontSize: scaledFont(13, fontScale) },
                          ]}
                        >
                          {draft.participants.length < 2
                            ? 'Tambahkan minimal 2 peserta dulu, lalu catat transaksi patungan di sini.'
                            : 'Belum ada transaksi. Tekan "Tambah Transaksi" untuk mencatat pengeluaran pertama.'}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.txListContainer}>
                        {draft.transactions.map((tx) => {
                          const payerName =
                            participantById.get(tx.payerId)?.name ?? tx.payerId;
                          const isCustom = tx.splitMethod === 'custom';
                          return (
                            <View
                              key={tx.id}
                              testID={`sb-tx-row-${tx.id}`}
                              style={styles.txCard}
                            >
                              <View style={styles.txTopRow}>
                                <View style={styles.txIconLead}>
                                  <Receipt
                                    size={16}
                                    strokeWidth={1.9}
                                    color={COLORS.pineDeep}
                                  />
                                </View>

                                <View style={styles.txTitleWrap}>
                                  <Text
                                    style={[
                                      styles.txTitle,
                                      { fontSize: scaledFont(15, fontScale) },
                                    ]}
                                    numberOfLines={1}
                                  >
                                    {tx.name}
                                  </Text>
                                  <View style={styles.txMetaRow}>
                                    <Text
                                      style={[
                                        styles.txSubtitle,
                                        { fontSize: scaledFont(12, fontScale) },
                                      ]}
                                    >
                                      Dibayar{' '}
                                      <Text style={styles.txPayerStrong}>
                                        {payerName}
                                      </Text>
                                    </Text>
                                    <View
                                      style={[
                                        styles.splitBadge,
                                        isCustom
                                          ? styles.splitBadgeCustom
                                          : styles.splitBadgeEqual,
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.splitBadgeText,
                                          isCustom
                                            ? styles.splitBadgeTextCustom
                                            : styles.splitBadgeTextEqual,
                                          { fontSize: scaledFont(10, fontScale) },
                                        ]}
                                      >
                                        {isCustom ? 'Custom' : 'Bagi Rata'} •{' '}
                                        {tx.participantIds.length} org
                                      </Text>
                                    </View>
                                  </View>
                                </View>

                                <Text
                                  style={[
                                    styles.txAmount,
                                    TABULAR_NUMS,
                                    { fontSize: scaledFont(16, fontScale) },
                                  ]}
                                >
                                  {formatIdr(tx.amount)}
                                </Text>
                              </View>

                              <View style={styles.txDivider} />

                              <View style={styles.txBottomRow}>
                                <View style={styles.txAllocWrap}>
                                  {tx.allocations.map((alloc) => (
                                    <View
                                      key={alloc.participantId}
                                      style={styles.txAllocPill}
                                    >
                                      <Text
                                        style={[
                                          styles.txAllocText,
                                          TABULAR_NUMS,
                                          { fontSize: scaledFont(11, fontScale) },
                                        ]}
                                      >
                                        {participantById.get(alloc.participantId)
                                          ?.name ?? alloc.participantId}
                                        : {formatIdr(alloc.amount)}
                                      </Text>
                                    </View>
                                  ))}
                                </View>

                                <View style={styles.txActions}>
                                  {tx.imageUri ? (
                                    <Pressable
                                      testID={`sb-tx-view-image-${tx.id}`}
                                      onPress={() =>
                                        setViewingTxImage({
                                          uri: tx.imageUri!,
                                          name: tx.name,
                                          amount: tx.amount,
                                        })
                                      }
                                      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                                        styles.txThumbBtn,
                                        (hovered || pressed) && styles.subtleHover,
                                      ]}
                                      accessibilityRole="button"
                                      accessibilityLabel={`Lihat foto transaksi ${tx.name}`}
                                    >
                                      <Image
                                        source={{ uri: tx.imageUri }}
                                        style={styles.txThumbImg}
                                        resizeMode="cover"
                                      />
                                      <Eye size={14} color={COLORS.pineDeep} />
                                    </Pressable>
                                  ) : null}
                                  <Pressable
                                    testID={`sb-edit-tx-${tx.id}`}
                                    onPress={() => handleOpenEditTx(tx)}
                                    style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                                      styles.iconActionBtn,
                                      (hovered || pressed) && styles.iconEditBtnHover,
                                    ]}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Edit transaksi ${tx.name}`}
                                  >
                                    <Pencil size={15} color={COLORS.inkSecondary} />
                                  </Pressable>
                                  <Pressable
                                    testID={`sb-delete-tx-${tx.id}`}
                                    onPress={() => {
                                      setSessionError(null);
                                      void deleteTransaction(tx.id);
                                    }}
                                    style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                                      styles.iconActionBtn,
                                      (hovered || pressed) && styles.iconDeleteBtnHover,
                                    ]}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Hapus transaksi ${tx.name}`}
                                  >
                                    <Trash2
                                      size={15}
                                      color={COLORS.stateDepletedText}
                                    />
                                  </Pressable>
                                </View>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    )}

                    {sessionError ? (
                      <View testID="sb-session-error" style={styles.errorBox}>
                        <Text
                          style={[
                            styles.errorText,
                            { fontSize: scaledFont(13, fontScale) },
                          ]}
                        >
                          {sessionError}
                        </Text>
                      </View>
                    ) : null}

                    <Pressable
                      testID="sb-calculate-btn"
                      onPress={handleCalculateSettlement}
                      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                        styles.calculateBtn,
                        (hovered || pressed) && styles.primaryBtnHover,
                      ]}
                      accessibilityRole="button"
                    >
                      <Calculator size={18} color={COLORS.matchaBright} />
                      <Text
                        style={[
                          styles.calculateBtnText,
                          { fontSize: scaledFont(14, fontScale) },
                        ]}
                      >
                        Hitung Settlement
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            )
          ) : selectedHistory ? (
            <SettlementResultView
              settlement={selectedHistory.settlement}
              participants={selectedHistory.participants}
              transactions={selectedHistory.transactions}
              completedDate={selectedHistory.localDate}
              readOnly
              fontScale={fontScale}
              onBack={() => {
                setSelectedHistoryId(null);
                setSavedNotice(null);
              }}
              onDeleteHistory={() => {
                const targetId = selectedHistory.id;
                setSelectedHistoryId(null);
                setSavedNotice(null);
                void deleteHistorySession(targetId);
              }}
            />
          ) : (
            <SplitBillHistoryList
              history={history}
              fontScale={fontScale}
              onSelectSession={(session) => {
                setSavedNotice(null);
                setSelectedHistoryId(session.id);
              }}
            />
          )}
        </View>
      </ScrollView>

      <SplitBillTransactionModal
        visible={txModalVisible}
        participants={draft.participants}
        editingTransaction={editingTx}
        fontScale={fontScale}
        onPickImage={onPickImage}
        onClose={() => {
          setTxModalVisible(false);
          setEditingTx(null);
        }}
        onSave={async (input) => {
          if (editingTx) {
            return updateTransaction(editingTx.id, input);
          }
          return addTransaction(input);
        }}
      />

      <SplitBillImageViewerModal
        visible={Boolean(viewingTxImage)}
        imageUri={viewingTxImage?.uri ?? null}
        transactionName={viewingTxImage?.name ?? ''}
        transactionAmount={viewingTxImage?.amount ?? 0}
        fontScale={fontScale}
        onClose={() => setViewingTxImage(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.sageCanvas,
  },
  centerState: {
    flex: 1,
    backgroundColor: COLORS.sageCanvas,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  loadingText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
  },
  shellContainer: {
    width: '100%',
    maxWidth: 560,
    gap: SPACING.lg,
  },
  shellWide: {
    maxWidth: 960,
  },
  headerBlock: {
    gap: SPACING.sm,
  },
  headerBlockWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.lg,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    flexShrink: 1,
  },
  headerIconBadge: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.pineDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
    gap: 2,
  },
  pageTitle: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    lineHeight: 19,
  },
  isolatedPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.matchaSoft,
    borderWidth: 1,
    borderColor: COLORS.matchaEdge,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
  },
  isolatedDot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.secondary,
  },
  isolatedPillText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.stateNormalText,
  },
  tabSwitcher: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.pill,
    padding: 4,
    gap: SPACING.xs,
    maxWidth: 360,
  },
  tabBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  tabBtnActive: {
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
  },
  tabBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkSecondary,
  },
  tabBtnTextActive: {
    color: COLORS.pineDeep,
  },
  savedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.stateNormalBg,
    borderWidth: 1,
    borderColor: COLORS.matchaEdge,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  savedBannerText: {
    flex: 1,
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.stateNormalText,
  },
  workspaceGrid: {
    gap: SPACING.xl,
  },
  column: {
    gap: SPACING.lg,
  },
  sessionCard: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  card: {
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  sectionAccentIcon: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.matchaSoft,
    borderWidth: 1,
    borderColor: COLORS.matchaEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
  },
  sessionNameBlock: {
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  participantBlock: {
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  fieldHelper: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  subtleHover: {
    opacity: 0.85,
  },
  primaryBtnHover: {
    backgroundColor: COLORS.pineSurface,
  },
  resetTriggerBtn: {
    minHeight: 36,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resetTriggerText: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 12,
    color: COLORS.inkSecondary,
  },
  confirmResetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  confirmResetBtn: {
    minHeight: 36,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.stateDepletedBg,
    paddingHorizontal: SPACING.md,
    justifyContent: 'center',
  },
  confirmResetBtnHover: {
    opacity: 0.85,
  },
  confirmResetText: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 12,
    color: COLORS.stateDepletedText,
  },
  cancelResetBtn: {
    minHeight: 36,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    paddingHorizontal: SPACING.md,
    justifyContent: 'center',
  },
  cancelResetText: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 12,
    color: COLORS.inkSecondary,
  },
  fieldGroup: {
    gap: SPACING.xs,
  },
  fieldLabel: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkPrimary,
  },
  input: {
    minHeight: MIN_TOUCH_TARGET,
    backgroundColor: COLORS.sageCanvas,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkPrimary,
  },
  inputOnWhite: {
    backgroundColor: COLORS.sageCanvas,
  },
  addParticipantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  addParticipantInput: {
    flex: 1,
    minWidth: 0,
  },
  addParticipantBtn: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addParticipantBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkOnDark,
  },
  participantChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  participantChip: {
    minHeight: MIN_TOUCH_TARGET,
    backgroundColor: COLORS.sageCanvas,
    borderWidth: 1,
    borderColor: COLORS.matchaEdge,
    borderRadius: RADIUS.pill,
    paddingLeft: 5,
    paddingRight: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  participantChipText: {
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.pineDeep,
  },
  removeChipBtn: {
    minWidth: 32,
    minHeight: 32,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeChipBtnHover: {
    backgroundColor: COLORS.stateDepletedBg,
  },
  emptyHint: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    lineHeight: 19,
  },
  emptyHintCentered: {
    textAlign: 'center',
    maxWidth: 360,
  },
  addTxBtn: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.matchaSoft,
    borderWidth: 1,
    borderColor: COLORS.matchaEdge,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addTxBtnHover: {
    backgroundColor: COLORS.matchaEdge,
  },
  addTxBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
  },
  summaryGrid: {
    gap: SPACING.sm,
  },
  summaryGridWide: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  summaryHeroTile: {
    flex: 1.5,
    backgroundColor: COLORS.pineDeep,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.xs,
    justifyContent: 'center',
  },
  summaryTileLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryHeroLabel: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkOnDarkMuted,
  },
  summaryHeroValue: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.inkOnDark,
  },
  summarySubRow: {
    flex: 1,
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  summarySubTile: {
    flex: 1,
    backgroundColor: COLORS.sageCanvas,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 4,
    justifyContent: 'center',
  },
  summaryLabel: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  summaryValue: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.pineDeep,
  },
  emptyTxBox: {
    backgroundColor: COLORS.sageCanvas,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyTxIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.matchaSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txListContainer: {
    gap: SPACING.sm,
  },
  txCard: {
    backgroundColor: COLORS.sageCanvas,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  txTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  txIconLead: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.matchaSoft,
    borderWidth: 1,
    borderColor: COLORS.matchaEdge,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  txTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  txTitle: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkPrimary,
  },
  txMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  txSubtitle: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  txPayerStrong: {
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.pineDeep,
  },
  splitBadge: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
  },
  splitBadgeEqual: {
    backgroundColor: COLORS.matchaSoft,
  },
  splitBadgeCustom: {
    backgroundColor: COLORS.stateCautionBg,
  },
  splitBadgeText: {
    fontFamily: FONTS.headingSemiBold,
  },
  splitBadgeTextEqual: {
    color: COLORS.stateNormalText,
  },
  splitBadgeTextCustom: {
    color: COLORS.stateCautionText,
  },
  txAmount: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.pineDeep,
  },
  txDivider: {
    height: 1,
    backgroundColor: COLORS.borderSage,
    opacity: 0.7,
  },
  txBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  txAllocWrap: {
    flex: 1,
    minWidth: 160,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  txAllocPill: {
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
  },
  txAllocText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  txActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txThumbBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.matchaEdge,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  txThumbImg: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  noticeBox: {
    backgroundColor: COLORS.stateCautionBg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  noticeText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateCautionText,
  },
  iconActionBtn: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconEditBtnHover: {
    backgroundColor: COLORS.matchaSoft,
    borderColor: COLORS.matchaEdge,
  },
  iconDeleteBtnHover: {
    backgroundColor: COLORS.stateDepletedBg,
    borderColor: COLORS.stateDepletedBg,
  },
  errorBox: {
    backgroundColor: COLORS.stateDepletedBg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  errorText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateDepletedText,
  },
  calculateBtn: {
    minHeight: 48,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
  },
  calculateBtnText: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkOnDark,
  },
});
