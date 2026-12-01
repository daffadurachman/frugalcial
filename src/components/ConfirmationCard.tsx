import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatIdr, parseIdrAmount } from '../domain/idr';
import type {
  IdrAmount,
  LocalDate,
  NotificationTransaction,
  PackageName,
  TransactionType,
} from '../domain/types';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import { COLORS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

export interface ConfirmationCardProps {
  readonly transaction: NotificationTransaction;
  readonly todayDate: LocalDate;
  readonly viewportWidth: number;
  readonly effectiveFontScale: number;
  readonly onConfirm: (
    tx: NotificationTransaction,
    targetDateMode?: 'today_quota' | 'original_date'
  ) => void;
  readonly onIgnore: (tx: NotificationTransaction) => void;
  readonly onEditConfirm: (
    tx: NotificationTransaction,
    amount: IdrAmount,
    txType: TransactionType,
    targetDateMode?: 'today_quota' | 'original_date'
  ) => void;
  readonly onMutePackage: (packageName: PackageName) => void;
}

export function ConfirmationCard({
  transaction,
  todayDate,
  viewportWidth,
  effectiveFontScale,
  onConfirm,
  onIgnore,
  onEditConfirm,
  onMutePackage,
}: ConfirmationCardProps) {
  const [editing, setEditing] = useState(false);
  const [draftAmount, setDraftAmount] = useState(String(transaction.amount));
  const [draftType, setDraftType] = useState<TransactionType>(transaction.type);
  const [editError, setEditError] = useState<string | null>(null);

  const stackActions = viewportWidth < 380 && effectiveFontScale >= 1.35;
  const isCrossDay = transaction.budgetDate !== todayDate;
  const snippet = transaction.rawPayload ?? transaction.note ?? '';

  function handleSaveEdit() {
    const num = Number(draftAmount.replace(/\D/g, ''));
    try {
      const valid = parseIdrAmount(num);
      setEditError(null);
      setEditing(false);
      onEditConfirm(transaction, valid, draftType);
    } catch {
      setEditError('Masukkan nominal IDR lebih dari Rp0.');
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Text
          style={[
            styles.appLabel,
            { fontSize: scaledFont(13, effectiveFontScale) },
          ]}
        >
          {transaction.sourceApp}
        </Text>
        {isCrossDay ? (
          <View style={styles.dateBadge}>
            <Text
              style={[
                styles.dateBadgeText,
                { fontSize: scaledFont(11, effectiveFontScale) },
              ]}
            >
              {transaction.budgetDate}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.amountRow}>
        <Text
          style={[
            styles.amountText,
            TABULAR_NUMS,
            { fontSize: scaledFont(20, effectiveFontScale) },
          ]}
        >
          {formatIdr(transaction.amount)}
        </Text>
        <Pressable
          onPress={() => setEditing((v) => !v)}
          style={styles.inlineLinkBtn}
          accessibilityRole="button"
        >
          <Text
            style={[
              styles.inlineLinkText,
              { fontSize: scaledFont(12, effectiveFontScale) },
            ]}
          >
            {editing ? 'Batal ubah' : 'Ubah / Income'}
          </Text>
        </Pressable>
      </View>

      {snippet ? (
        <Text
          numberOfLines={1}
          style={[
            styles.snippet,
            { fontSize: scaledFont(13, effectiveFontScale) },
          ]}
        >
          {snippet}
        </Text>
      ) : null}

      {editing ? (
        <View style={styles.editPanel}>
          <TextInput
            value={draftAmount}
            onChangeText={setDraftAmount}
            keyboardType="number-pad"
            style={[styles.editInput, TABULAR_NUMS]}
            accessibilityLabel="Nominal transaksi"
          />
          <View style={styles.typeToggleRow}>
            <Pressable
              onPress={() => setDraftType('expense')}
              style={[
                styles.typeBtn,
                draftType === 'expense' && styles.typeBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.typeBtnText,
                  draftType === 'expense' && styles.typeBtnTextActive,
                ]}
              >
                Expense
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setDraftType('income')}
              style={[
                styles.typeBtn,
                draftType === 'income' && styles.typeBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.typeBtnText,
                  draftType === 'income' && styles.typeBtnTextActive,
                ]}
              >
                Income
              </Text>
            </Pressable>
          </View>
          {editError ? <Text style={styles.errorText}>{editError}</Text> : null}
          <Pressable onPress={handleSaveEdit} style={styles.confirmBtn}>
            <Text style={styles.confirmText}>Simpan & Konfirmasi</Text>
          </Pressable>
        </View>
      ) : (
        <View
          testID="confirmation-actions"
          style={[
            styles.actionsRow,
            { flexDirection: stackActions ? 'column' : 'row' },
          ]}
        >
          <Pressable
            onPress={() =>
              onConfirm(transaction, isCrossDay ? 'today_quota' : undefined)
            }
            style={[styles.confirmBtn, !stackActions && styles.flexBtn]}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.confirmText,
                { fontSize: scaledFont(14, effectiveFontScale) },
              ]}
            >
              {isCrossDay ? 'Masuk kuota hari ini' : 'Confirm'}
            </Text>
          </Pressable>

          {isCrossDay ? (
            <Pressable
              onPress={() => onConfirm(transaction, 'original_date')}
              style={[styles.ignoreBtn, !stackActions && styles.flexBtn]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.ignoreText,
                  { fontSize: scaledFont(13, effectiveFontScale) },
                ]}
              >
                {`Catat di ${transaction.budgetDate}`}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => onIgnore(transaction)}
            style={[styles.ignoreBtn, !stackActions && styles.flexBtn]}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.ignoreText,
                { fontSize: scaledFont(14, effectiveFontScale) },
              ]}
            >
              Ignore
            </Text>
          </Pressable>
        </View>
      )}

      <Pressable
        onPress={() => onMutePackage(transaction.sourcePackage)}
        style={styles.muteBtn}
        accessibilityRole="button"
      >
        <Text
          style={[
            styles.muteText,
            { fontSize: scaledFont(12, effectiveFontScale) },
          ]}
        >
          {`Bisukan notifikasi dari ${transaction.sourceApp}`}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.bgSurface,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  appLabel: {
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  dateBadge: {
    backgroundColor: COLORS.bgSubtle,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.sm,
  },
  dateBadgeText: {
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  amountText: {
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  inlineLinkBtn: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  inlineLinkText: {
    color: COLORS.accent,
    fontWeight: '500',
  },
  snippet: {
    color: COLORS.textSecondary,
  },
  actionsRow: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  flexBtn: {
    flex: 1,
  },
  confirmBtn: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  confirmText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  ignoreBtn: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  ignoreText: {
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  muteBtn: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
  muteText: {
    color: COLORS.textMuted,
  },
  editPanel: {
    gap: SPACING.sm,
  },
  editInput: {
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    minHeight: MIN_TOUCH_TARGET,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.bgCanvas,
  },
  typeToggleRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  typeBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeBtnActive: {
    backgroundColor: COLORS.accentSurface,
    borderColor: COLORS.accent,
  },
  typeBtnText: {
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  typeBtnTextActive: {
    color: COLORS.accent,
    fontWeight: '600',
  },
  errorText: {
    color: '#991B1B',
    fontSize: 12,
  },
});
