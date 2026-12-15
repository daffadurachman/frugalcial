import React, { useContext } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { formatIdr } from '../domain/idr';
import type { DayStripItem, LedgerTransaction } from '../domain/types';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import {
  COLORS,
  ELEVATION,
  FONTS,
  RADIUS,
  SPACING,
  TABULAR_NUMS,
} from '../ui/theme';
import { TransactionRow } from './TransactionRow';

export interface DaySummarySheetProps {
  readonly visible: boolean;
  readonly dayItem: DayStripItem | null;
  readonly dateLabel: string;
  readonly transactions: readonly LedgerTransaction[];
  readonly privacyMasked: boolean;
  readonly compactMode: boolean;
  readonly fontScale: number;
  readonly onClose: () => void;
  readonly onSelectTransaction: (tx: LedgerTransaction) => void;
}

export function DaySummarySheet({
  visible,
  dayItem,
  dateLabel,
  transactions,
  privacyMasked,
  compactMode,
  fontScale,
  onClose,
  onSelectTransaction,
}: DaySummarySheetProps) {
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const isOver = dayItem?.status === 'overbudget';
  const isControlled = dayItem?.status === 'controlled';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Tutup ringkasan tanggal"
        />
        <View
          testID="day-summary-sheet"
          style={[
            styles.sheet,
            { paddingBottom: Math.max(SPACING.xl, insets.bottom + SPACING.md) },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Text style={[styles.title, { fontSize: scaledFont(17, fontScale) }]}>
                {dateLabel}
              </Text>
              {isControlled || isOver ? (
                <View
                  style={[
                    styles.statusPill,
                    isOver ? styles.statusPillOver : styles.statusPillOk,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      isOver ? styles.statusTextOver : styles.statusTextOk,
                      { fontSize: scaledFont(11, fontScale) },
                    ]}
                  >
                    {isOver ? 'Overbudget' : 'Sesuai Kuota'}
                  </Text>
                </View>
              ) : null}
            </View>

            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
            >
              <Text style={styles.closeText}>Tutup</Text>
            </Pressable>
          </View>

          {dayItem ? (
            <View style={styles.summaryStrip}>
              <Text
                style={[
                  styles.summaryText,
                  TABULAR_NUMS,
                  { fontSize: scaledFont(13, fontScale) },
                ]}
              >
                {privacyMasked
                  ? 'Terpakai Rp ••••••'
                  : dayItem.effectiveAllocation !== null
                  ? `Terpakai ${formatIdr(dayItem.spent)} dari kuota ${formatIdr(dayItem.effectiveAllocation)}`
                  : `Terpakai ${formatIdr(dayItem.spent)}`}
              </Text>
              <Text style={[styles.hintText, { fontSize: scaledFont(11, fontScale) }]}>
                Kartu utama di Beranda tetap menampilkan kuota Hari Ini.
              </Text>
            </View>
          ) : null}

          {transactions.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text
                style={[styles.emptyText, { fontSize: scaledFont(13, fontScale) }]}
              >
                Tidak ada pengeluaran terkonfirmasi pada tanggal ini.
              </Text>
            </View>
          ) : (
            <ScrollView style={styles.txScroll}>
              <View style={styles.txList}>
                {transactions.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    effectiveFontScale={fontScale}
                    compactMode={compactMode}
                    privacyMasked={privacyMasked}
                    onPress={(item) => {
                      onClose();
                      onSelectTransaction(item);
                    }}
                  />
                ))}
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayScrim,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '76%',
    backgroundColor: COLORS.surfaceWhite,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
    ...ELEVATION.overlay,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  title: {
    fontFamily: FONTS.headingBold,
    color: COLORS.pineDeep,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  statusPillOk: {
    backgroundColor: COLORS.matchaSoft,
  },
  statusPillOver: {
    backgroundColor: COLORS.stateDepletedBg,
  },
  statusText: {
    fontFamily: FONTS.headingSemiBold,
  },
  statusTextOk: {
    color: COLORS.stateNormalText,
  },
  statusTextOver: {
    color: COLORS.stateDepletedText,
  },
  closeBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    justifyContent: 'center',
  },
  closeText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.stateNormalText,
    fontSize: 14,
  },
  summaryStrip: {
    backgroundColor: COLORS.sageCanvas,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.md,
    gap: 2,
  },
  summaryText: {
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.pineDeep,
  },
  hintText: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  emptyBox: {
    paddingVertical: SPACING.lg,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  txScroll: {
    maxHeight: 340,
  },
  txList: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceWhite,
    overflow: 'hidden',
  },
});
