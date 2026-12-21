import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  Trash2,
} from 'lucide-react-native';
import { formatIdr } from '../../domain/idr';
import type {
  SettlementResult,
  SplitBillParticipant,
  SplitBillTransaction,
} from '../../splitBill/types';
import { MIN_TOUCH_TARGET, scaledFont } from '../../ui/accessibility';
import { COLORS, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../../ui/theme';
import { ParticipantAvatar } from './ParticipantAvatar';
import { SplitBillImageViewerModal } from './SplitBillImageViewerModal';

const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export function formatIndonesianLocalDate(localDate: string): string {
  const parts = localDate.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const monthLabel = SHORT_MONTHS_ID[month - 1] ?? 'Jan';
  return `${day} ${monthLabel} ${year}`;
}

export interface SettlementResultViewProps {
  readonly settlement: SettlementResult;
  readonly participants: readonly SplitBillParticipant[];
  readonly transactions: readonly SplitBillTransaction[];
  readonly completedDate?: string;
  readonly readOnly: boolean;
  readonly fontScale: number;
  readonly onBack: () => void;
  readonly onFinishAndSave?: () => void;
  readonly onDeleteHistory?: () => void;
  readonly saving?: boolean;
}

export function SettlementResultView({
  settlement,
  participants,
  transactions,
  completedDate,
  readOnly,
  fontScale,
  onBack,
  onFinishAndSave,
  onDeleteHistory,
  saving = false,
}: SettlementResultViewProps) {
  const participantMap = useMemo(
    () => new Map(participants.map((p) => [p.id, p.name])),
    [participants]
  );
  const participantIndexMap = useMemo(
    () => new Map(participants.map((p, index) => [p.id, index])),
    [participants]
  );
  const [viewingTxImage, setViewingTxImage] = useState<{
    readonly uri: string;
    readonly name: string;
    readonly amount: number;
  } | null>(null);

  return (
    <View style={styles.container}>
      <View style={styles.topActionRow}>
        <Pressable
          testID="sb-result-back-btn"
          onPress={onBack}
          style={styles.backBtn}
          accessibilityRole="button"
        >
          <ArrowLeft size={16} color={COLORS.pineDeep} />
          <Text style={[styles.backBtnText, { fontSize: scaledFont(13, fontScale) }]}>
            {readOnly ? 'Kembali ke Riwayat' : 'Kembali Edit'}
          </Text>
        </Pressable>

        {readOnly ? (
          <View style={styles.topRightActions}>
            <View style={styles.readonlyPill}>
              <Text
                style={[
                  styles.readonlyPillText,
                  { fontSize: scaledFont(11, fontScale) },
                ]}
              >
                Arsip Selesai
              </Text>
            </View>
            {onDeleteHistory ? (
              <Pressable
                testID="sb-delete-history-btn"
                onPress={onDeleteHistory}
                style={styles.deleteBtn}
                accessibilityRole="button"
                accessibilityLabel="Hapus riwayat sesi ini"
              >
                <Trash2 size={16} color={COLORS.stateDepletedText} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      <View testID="sb-hero-summary" style={styles.heroCard}>
        <Text
          style={[styles.heroEyebrow, { fontSize: scaledFont(12, fontScale) }]}
        >
          {completedDate
            ? `Selesai • ${formatIndonesianLocalDate(completedDate)}`
            : 'Ringkasan Settlement'}
        </Text>

        <View style={styles.heroSummaryRow}>
          <View style={styles.heroMain}>
            <Text
              style={[styles.heroSessionName, { fontSize: scaledFont(20, fontScale) }]}
            >
              {settlement.sessionName}
            </Text>

            <Text
              style={[
                styles.heroTotalAmount,
                TABULAR_NUMS,
                { fontSize: scaledFont(30, fontScale) },
              ]}
            >
              {formatIdr(settlement.totalAmount)}
            </Text>
            <Text
              style={[
                styles.heroCaption,
                { fontSize: scaledFont(11, fontScale) },
              ]}
            >
              Total pengeluaran yang perlu dibagi bersama
            </Text>
          </View>

          <View style={styles.heroStatsColumn}>
            <View style={styles.heroStatChip}>
              <Text
                style={[
                  styles.heroStatText,
                  TABULAR_NUMS,
                  { fontSize: scaledFont(12, fontScale) },
                ]}
              >
                {settlement.transactionCount} transaksi
              </Text>
            </View>
            <View style={styles.heroStatChip}>
              <Text
                style={[
                  styles.heroStatText,
                  TABULAR_NUMS,
                  { fontSize: scaledFont(12, fontScale) },
                ]}
              >
                {settlement.participantCount} peserta
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleGroup}>
            <View style={styles.sectionIconBadge}>
              <ArrowLeftRight size={16} color={COLORS.stateNormalText} />
            </View>
            <Text style={[styles.sectionTitle, { fontSize: scaledFont(16, fontScale) }]}>
              Instruksi Transfer
            </Text>
          </View>
          <View style={styles.sectionSubtitlePill}>
            <Text
              style={[styles.sectionSubtitle, { fontSize: scaledFont(11, fontScale) }]}
            >
              {settlement.transfers.length === 0
                ? 'Semua saldo impas'
                : `Minimal ${settlement.transfers.length} transfer`}
            </Text>
          </View>
        </View>
        <Text
          style={[
            styles.sectionDescription,
            { fontSize: scaledFont(12, fontScale) },
          ]}
        >
          Cara paling praktis buat melunasi semua patungan tanpa ribet.
        </Text>

        {settlement.transfers.length === 0 ? (
          <View testID="sb-zero-transfers" style={styles.zeroBalanceBox}>
            <CheckCircle2 size={20} color={COLORS.stateNormalText} />
            <Text
              style={[
                styles.zeroBalanceText,
                { fontSize: scaledFont(13, fontScale) },
              ]}
            >
              Semuanya sudah pas! Tidak ada yang perlu transfer lagi.
            </Text>
          </View>
        ) : (
          <View style={styles.listGap}>
            {settlement.transfers.map((tr, idx) => (
              <Pressable
                key={`${tr.fromParticipantId}-${tr.toParticipantId}-${idx}`}
                testID={`sb-transfer-row-${idx}`}
                style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                  styles.transferRow,
                  (hovered || pressed) && styles.transferRowHover,
                ]}
                accessibilityRole="text"
              >
                <View style={styles.transferParties}>
                  <View style={styles.transferParty}>
                    <ParticipantAvatar
                      name={tr.fromName}
                      participantIndex={participantIndexMap.get(tr.fromParticipantId) ?? 0}
                    />
                    <Text
                      style={[
                        styles.transferFrom,
                        { fontSize: scaledFont(13, fontScale) },
                      ]}
                      numberOfLines={1}
                    >
                      {tr.fromName}
                    </Text>
                  </View>
                  <View style={styles.transferArrowBadge}>
                    <ArrowRight size={14} color={COLORS.stateNormalText} />
                  </View>
                  <View style={styles.transferParty}>
                    <ParticipantAvatar
                      name={tr.toName}
                      participantIndex={participantIndexMap.get(tr.toParticipantId) ?? 0}
                    />
                    <Text
                      style={[
                        styles.transferTo,
                        { fontSize: scaledFont(13, fontScale) },
                      ]}
                      numberOfLines={1}
                    >
                      {tr.toName}
                    </Text>
                  </View>
                </View>

                <View style={styles.transferAmountPill}>
                  <Text
                    style={[
                      styles.transferAmount,
                      TABULAR_NUMS,
                      { fontSize: scaledFont(14, fontScale) },
                    ]}
                  >
                    {formatIdr(tr.amount)}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={[styles.sectionTitle, { fontSize: scaledFont(16, fontScale) }]}>
          Saldo Bersih Peserta
        </Text>
        <Text
          style={[
            styles.sectionDescription,
            { fontSize: scaledFont(12, fontScale) },
          ]}
        >
          Perbandingan uang yang sudah ditalangi dan porsi masing-masing.
        </Text>

        <View style={styles.listGap}>
          {settlement.balances.map((bal) => {
            const isPositive = bal.netBalance > 0;
            const isNegative = bal.netBalance < 0;
            return (
              <Pressable
                key={bal.participantId}
                testID={`sb-balance-${bal.name}`}
                style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                  styles.balanceRow,
                  (hovered || pressed) && styles.balanceRowHover,
                ]}
                accessibilityRole="text"
              >
                <View style={styles.balanceLeft}>
                  <View style={styles.balanceIdentity}>
                    <ParticipantAvatar
                      name={bal.name}
                      participantIndex={participantIndexMap.get(bal.participantId) ?? 0}
                    />
                    <Text
                      style={[
                        styles.balanceName,
                        { fontSize: scaledFont(14, fontScale) },
                      ]}
                      numberOfLines={1}
                    >
                      {bal.name}
                    </Text>
                  </View>
                  <View style={styles.balanceMetaRow}>
                    <View style={styles.balanceMetaPill}>
                      <Text style={[styles.balanceMetaLabel, { fontSize: scaledFont(10, fontScale) }]}>
                        Bayar
                      </Text>
                      <Text
                        style={[
                          styles.balanceMetaValue,
                          TABULAR_NUMS,
                          { fontSize: scaledFont(11, fontScale) },
                        ]}
                      >
                        {formatIdr(bal.totalPaid)}
                      </Text>
                    </View>
                    <View style={styles.balanceMetaPill}>
                      <Text style={[styles.balanceMetaLabel, { fontSize: scaledFont(10, fontScale) }]}>
                        Bagian
                      </Text>
                      <Text
                        style={[
                          styles.balanceMetaValue,
                          TABULAR_NUMS,
                          { fontSize: scaledFont(11, fontScale) },
                        ]}
                      >
                        {formatIdr(bal.totalShare)}
                      </Text>
                    </View>
                  </View>
                </View>

                <View
                  style={[
                    styles.balanceStatusPill,
                    isPositive
                      ? styles.balanceStatusPillPositive
                      : isNegative
                      ? styles.balanceStatusPillNegative
                      : styles.balanceStatusPillZero,
                  ]}
                >
                  {isPositive ? (
                    <ArrowDownLeft size={14} color={COLORS.stateNormalText} />
                  ) : isNegative ? (
                    <ArrowUpRight size={14} color={COLORS.stateCriticalText} />
                  ) : (
                    <CheckCircle2 size={14} color={COLORS.inkSecondary} />
                  )}
                  <Text
                    style={[
                      styles.balanceStatusText,
                      isPositive
                        ? styles.balancePosText
                        : isNegative
                        ? styles.balanceNegText
                        : styles.balanceZeroText,
                      { fontSize: scaledFont(11, fontScale) },
                    ]}
                  >
                    {isPositive
                      ? 'Menerima'
                      : isNegative
                      ? 'Harus Bayar'
                      : 'Sudah impas'}
                  </Text>
                  <Text
                    style={[
                      styles.balanceAmount,
                      TABULAR_NUMS,
                      isPositive
                        ? styles.balancePosText
                        : isNegative
                        ? styles.balanceNegText
                        : styles.balanceZeroText,
                      { fontSize: scaledFont(13, fontScale) },
                    ]}
                  >
                    {isPositive
                      ? `+${formatIdr(bal.netBalance)}`
                      : formatIdr(bal.netBalance)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={[styles.sectionTitle, { fontSize: scaledFont(16, fontScale) }]}>
          Rincian Transaksi ({transactions.length})
        </Text>
        <Text
          style={[
            styles.sectionDescription,
            { fontSize: scaledFont(12, fontScale) },
          ]}
        >
          Semua nota yang ikut dihitung dalam sesi ini.
        </Text>

        <View style={styles.listGap}>
          {transactions.map((tx) => {
            const payerName = participantMap.get(tx.payerId) ?? tx.payerId;
            return (
              <View key={tx.id} style={styles.txDetailCard}>
                <View style={styles.txHeaderRow}>
                  <Text
                    style={[
                      styles.txName,
                      { fontSize: scaledFont(14, fontScale) },
                    ]}
                  >
                    {tx.name}
                  </Text>
                  <Text
                    style={[
                      styles.txAmount,
                      TABULAR_NUMS,
                      { fontSize: scaledFont(14, fontScale) },
                    ]}
                  >
                    {formatIdr(tx.amount)}
                  </Text>
                </View>
                <Text
                  style={[styles.txMeta, { fontSize: scaledFont(12, fontScale) }]}
                >
                  Dibayar {payerName} •{' '}
                  {tx.splitMethod === 'equal' ? 'Bagi Rata' : 'Custom'}
                </Text>
                <View style={styles.allocChips}>
                  {tx.allocations.map((alloc) => (
                    <View key={alloc.participantId} style={styles.allocChip}>
                      <Text
                        style={[
                          styles.allocChipText,
                          TABULAR_NUMS,
                          { fontSize: scaledFont(11, fontScale) },
                        ]}
                      >
                        {participantMap.get(alloc.participantId) ??
                          alloc.participantId}
                        : {formatIdr(alloc.amount)}
                      </Text>
                    </View>
                  ))}
                </View>
                {tx.imageUri ? (
                  <Pressable
                    testID={`sb-result-view-image-${tx.id}`}
                    onPress={() =>
                      setViewingTxImage({
                        uri: tx.imageUri!,
                        name: tx.name,
                        amount: tx.amount,
                      })
                    }
                    style={styles.txImageAttachBtn}
                    accessibilityRole="button"
                    accessibilityLabel={`Lihat foto transaksi ${tx.name}`}
                  >
                    <Image
                      source={{ uri: tx.imageUri }}
                      style={styles.txImageThumb}
                      resizeMode="cover"
                    />
                    <Eye size={14} color={COLORS.pineDeep} />
                    <Text
                      style={[
                        styles.txImageAttachText,
                        { fontSize: scaledFont(12, fontScale) },
                      ]}
                    >
                      Lihat Foto Struk
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>

      {!readOnly && onFinishAndSave ? (
        <Pressable
          testID="sb-finish-save-btn"
          onPress={onFinishAndSave}
          disabled={saving}
          style={[styles.finishBtn, saving && styles.finishBtnDisabled]}
          accessibilityRole="button"
        >
          <Text
            style={[
              styles.finishBtnText,
              { fontSize: scaledFont(15, fontScale) },
            ]}
          >
            {saving ? 'Menyimpan...' : 'Selesai & Simpan ke Riwayat'}
          </Text>
        </Pressable>
      ) : null}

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
  container: {
    gap: SPACING.lg,
  },
  topActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  backBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  backBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  readonlyPill: {
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.matchaSoft,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
  },
  readonlyPillText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.stateNormalText,
  },
  deleteBtn: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.stateDepletedBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    backgroundColor: COLORS.pineDeep,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.sm,
  },
  heroEyebrow: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkOnDarkMuted,
  },
  heroSummaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  heroMain: {
    flex: 1,
    flexBasis: 240,
    gap: SPACING.xs,
    minWidth: 0,
  },
  heroStatsColumn: {
    alignItems: 'flex-end',
    gap: SPACING.xs,
    marginLeft: 'auto',
  },
  heroSessionName: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkOnDark,
  },
  heroTotalAmount: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.inkOnDark,
  },
  heroCaption: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkOnDarkMuted,
  },
  heroStatChip: {
    backgroundColor: COLORS.pineSurface,
    borderRadius: RADIUS.pill,
    maxWidth: '100%',
    paddingHorizontal: SPACING.md,
    paddingVertical: 5,
  },
  heroStatText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkOnDarkMuted,
  },
  card: {
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  sectionIconBadge: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.matchaSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionSubtitlePill: {
    backgroundColor: COLORS.matchaSoft,
    borderWidth: 1,
    borderColor: COLORS.matchaEdge,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
  },
  sectionTitle: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkPrimary,
  },
  sectionDescription: {
    marginTop: -SPACING.sm,
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    lineHeight: 18,
  },
  sectionSubtitle: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.stateNormalText,
  },
  listGap: {
    gap: SPACING.sm,
  },
  zeroBalanceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.stateNormalBg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  zeroBalanceText: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateNormalText,
  },
  transferRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  transferRowHover: {
    backgroundColor: COLORS.sageCanvas,
    borderColor: COLORS.matchaEdge,
  },
  transferParties: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.md,
    minWidth: 0,
  },
  transferParty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexShrink: 1,
    minWidth: 0,
  },
  transferArrowBadge: {
    width: 26,
    height: 26,
    flexShrink: 0,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.matchaSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transferFrom: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkPrimary,
    flexShrink: 1,
  },
  transferTo: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
    flexShrink: 1,
  },
  transferAmountPill: {
    backgroundColor: COLORS.matchaSoft,
    borderRadius: RADIUS.pill,
    width: 160,
    maxWidth: '100%',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexShrink: 1,
    marginLeft: 'auto',
  },
  transferAmount: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.pineDeep,
    textAlign: 'center',
    flexShrink: 1,
  },
  balanceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  balanceRowHover: {
    backgroundColor: COLORS.sageCanvas,
    borderColor: COLORS.matchaEdge,
  },
  balanceLeft: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 512,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
    minWidth: 0,
  },
  balanceIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    width: 176,
    maxWidth: '100%',
    flexShrink: 1,
    minWidth: 0,
  },
  balanceName: {
    flex: 1,
    flexShrink: 1,
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkPrimary,
  },
  balanceMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  balanceMetaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    justifyContent: 'space-between',
    backgroundColor: COLORS.sageCanvas,
    borderRadius: RADIUS.pill,
    width: 160,
    maxWidth: '100%',
    flexShrink: 1,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
  },
  balanceMetaLabel: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  balanceMetaValue: {
    flexShrink: 1,
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.inkPrimary,
  },
  balanceStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    marginLeft: 'auto',
    width: 208,
    maxWidth: '100%',
    flexShrink: 1,
  },
  balanceStatusPillPositive: {
    backgroundColor: COLORS.stateNormalBg,
  },
  balanceStatusPillNegative: {
    backgroundColor: COLORS.stateCriticalBg,
  },
  balanceStatusPillZero: {
    backgroundColor: COLORS.surfaceMuted,
  },
  balanceAmount: {
    fontFamily: FONTS.bodyBold,
    flexShrink: 1,
  },
  balanceStatusText: {
    fontFamily: FONTS.headingSemiBold,
  },
  balancePosText: {
    color: COLORS.stateNormalText,
  },
  balanceNegText: {
    color: COLORS.stateCriticalText,
  },
  balanceZeroText: {
    color: COLORS.inkSecondary,
  },
  txDetailCard: {
    backgroundColor: COLORS.sageCanvas,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  txHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  txName: {
    flex: 1,
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkPrimary,
  },
  txAmount: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.inkPrimary,
  },
  txMeta: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  allocChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginTop: 4,
  },
  allocChip: {
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
  },
  allocChipText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  txImageAttachBtn: {
    alignSelf: 'flex-start',
    minHeight: MIN_TOUCH_TARGET,
    marginTop: SPACING.xs,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.matchaEdge,
    borderRadius: RADIUS.pill,
    paddingLeft: 6,
    paddingRight: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  txImageThumb: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  txImageAttachText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
  },
  finishBtn: {
    minHeight: 50,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },
  finishBtnDisabled: {
    opacity: 0.6,
  },
  finishBtnText: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkOnDark,
  },
});
