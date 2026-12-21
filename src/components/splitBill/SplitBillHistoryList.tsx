import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, History } from 'lucide-react-native';
import { formatIdr } from '../../domain/idr';
import type { CompletedSplitBillSession } from '../../splitBill/types';
import { MIN_TOUCH_TARGET, scaledFont } from '../../ui/accessibility';
import { COLORS, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../../ui/theme';
import { formatIndonesianLocalDate } from './SettlementResultView';

export interface SplitBillHistoryListProps {
  readonly history: readonly CompletedSplitBillSession[];
  readonly fontScale: number;
  readonly onSelectSession: (session: CompletedSplitBillSession) => void;
}

export function SplitBillHistoryList({
  history,
  fontScale,
  onSelectSession,
}: SplitBillHistoryListProps) {
  if (history.length === 0) {
    return (
      <View testID="sb-history-empty" style={styles.emptyCard}>
        <View style={styles.emptyIconWrap}>
          <History size={24} color={COLORS.secondary} />
        </View>
        <Text style={[styles.emptyTitle, { fontSize: scaledFont(16, fontScale) }]}>
          Belum ada riwayat Split Bill
        </Text>
        <Text style={[styles.emptyBody, { fontSize: scaledFont(13, fontScale) }]}>
          Selesaikan sesi patungan di tab Sesi Aktif untuk menyimpannya sebagai arsip riwayat.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.list}>
      {history.map((session) => (
        <Pressable
          key={session.id}
          testID={`sb-history-item-${session.id}`}
          onPress={() => onSelectSession(session)}
          style={styles.itemCard}
          accessibilityRole="button"
          accessibilityLabel={`Buka riwayat ${session.name}`}
        >
          <View style={styles.itemLeft}>
            <Text
              style={[styles.itemName, { fontSize: scaledFont(15, fontScale) }]}
              numberOfLines={1}
            >
              {session.name}
            </Text>
            <Text
              style={[
                styles.itemMeta,
                TABULAR_NUMS,
                { fontSize: scaledFont(12, fontScale) },
              ]}
            >
              {formatIndonesianLocalDate(session.localDate)} •{' '}
              {session.transactions.length} transaksi • {session.participants.length}{' '}
              peserta
            </Text>
          </View>

          <View style={styles.itemRight}>
            <View style={styles.amountWrap}>
              <Text
                style={[
                  styles.itemAmount,
                  TABULAR_NUMS,
                  { fontSize: scaledFont(14, fontScale) },
                ]}
              >
                {formatIdr(session.settlement.totalAmount)}
              </Text>
              <Text
                style={[
                  styles.itemTransfers,
                  TABULAR_NUMS,
                  { fontSize: scaledFont(11, fontScale) },
                ]}
              >
                {session.settlement.transfers.length === 0
                  ? 'Impas'
                  : `${session.settlement.transfers.length} transfer`}
              </Text>
            </View>
            <ChevronRight size={18} color={COLORS.inkSecondary} />
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyCard: {
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.matchaSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  emptyTitle: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkPrimary,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    maxWidth: 320,
  },
  list: {
    gap: SPACING.sm,
  },
  itemCard: {
    minHeight: Math.max(68, MIN_TOUCH_TARGET),
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  itemLeft: {
    flex: 1,
    gap: 4,
  },
  itemName: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkPrimary,
  },
  itemMeta: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  itemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  amountWrap: {
    alignItems: 'flex-end',
    gap: 2,
  },
  itemAmount: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.pineDeep,
  },
  itemTransfers: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateNormalText,
  },
});
