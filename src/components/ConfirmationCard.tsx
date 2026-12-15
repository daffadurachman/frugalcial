import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MoreVertical } from 'lucide-react-native';
import { formatIdr, parseIdrAmount } from '../domain/idr';
import type {
  IdrAmount,
  LocalDate,
  NotificationTransaction,
  PackageName,
  TransactionCategory,
  TransactionType,
} from '../domain/types';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import { CATEGORY_LIST, CategoryIcon, getCategoryMeta } from '../ui/categories';
import { COLORS, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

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
    targetDateMode?: 'today_quota' | 'original_date',
    category?: TransactionCategory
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftAmount, setDraftAmount] = useState(String(transaction.amount));
  const [draftType, setDraftType] = useState<TransactionType>(transaction.type);
  const [draftCategory, setDraftCategory] = useState<TransactionCategory>(
    transaction.category
  );
  const [editError, setEditError] = useState<string | null>(null);

  const isCrossDay = transaction.budgetDate !== todayDate;
  const stackActions =
    (viewportWidth < 380 && effectiveFontScale >= 1.35) ||
    (isCrossDay && viewportWidth < 420);
  const snippet = transaction.rawPayload ?? transaction.note ?? '';
  const detectedCategoryMeta = getCategoryMeta(transaction.category);

  function handleSaveEdit() {
    const num = Number(draftAmount.replace(/\D/g, ''));
    try {
      const valid = parseIdrAmount(num);
      setEditError(null);
      setEditing(false);
      setMenuOpen(false);
      onEditConfirm(
        transaction,
        valid,
        draftType,
        isCrossDay ? 'today_quota' : undefined,
        draftCategory
      );
    } catch {
      setEditError('Masukkan nominal lebih dari Rp0.');
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.topLeft}>
          <View style={styles.pendingPill}>
            <Text
              style={[
                styles.pendingPillText,
                { fontSize: scaledFont(11, effectiveFontScale) },
              ]}
            >
              Menunggu
            </Text>
          </View>
          <Text
            numberOfLines={1}
            style={[
              styles.appLabel,
              { fontSize: scaledFont(13, effectiveFontScale) },
            ]}
          >
            {transaction.sourceApp}
          </Text>
          <View style={styles.categoryBadge}>
            <CategoryIcon
              category={transaction.category}
              size={12}
              color={COLORS.pineDeep}
            />
            <Text
              style={[
                styles.categoryBadgeText,
                { fontSize: scaledFont(11, effectiveFontScale) },
              ]}
            >
              {detectedCategoryMeta.label}
            </Text>
          </View>
          {isCrossDay ? (
            <View style={styles.dateBadge}>
              <Text
                style={[
                  styles.dateBadgeText,
                  TABULAR_NUMS,
                  { fontSize: scaledFont(11, effectiveFontScale) },
                ]}
              >
                {transaction.budgetDate}
              </Text>
            </View>
          ) : null}
        </View>

        <Pressable
          testID="confirmation-overflow-btn"
          onPress={() => {
            setMenuOpen((v) => !v);
            if (editing) setEditing(false);
          }}
          style={styles.overflowBtn}
          accessibilityRole="button"
          accessibilityLabel={`Opsi lain untuk ${transaction.sourceApp}`}
        >
          <MoreVertical size={18} strokeWidth={2} color={COLORS.inkSecondary} />
        </Pressable>
      </View>

      <Text
        style={[
          styles.amountText,
          TABULAR_NUMS,
          { fontSize: scaledFont(20, effectiveFontScale) },
        ]}
      >
        {formatIdr(transaction.amount)}
      </Text>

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

      {menuOpen && !editing ? (
        <View style={styles.menuBox}>
          <Pressable
            onPress={() => {
              setDraftCategory(transaction.category);
              setEditing(true);
              setMenuOpen(false);
            }}
            style={styles.menuItem}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.menuItemText,
                { fontSize: scaledFont(13, effectiveFontScale) },
              ]}
            >
              Ubah nominal & kategori
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setMenuOpen(false);
              onEditConfirm(
                transaction,
                transaction.amount,
                'income',
                isCrossDay ? 'today_quota' : undefined,
                'lainnya'
              );
            }}
            style={styles.menuItem}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.menuItemText,
                { fontSize: scaledFont(13, effectiveFontScale) },
              ]}
            >
              Tandai Pemasukan
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setMenuOpen(false);
              onMutePackage(transaction.sourcePackage);
            }}
            style={styles.menuItem}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.menuMuteText,
                { fontSize: scaledFont(13, effectiveFontScale) },
              ]}
            >
              {`Bisukan notifikasi ${transaction.sourceApp}`}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {editing ? (
        <View style={styles.editPanel}>
          <TextInput
            value={draftAmount}
            onChangeText={(t) => setDraftAmount(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
            style={[styles.editInput, TABULAR_NUMS]}
            accessibilityLabel="Nominal transaksi"
          />
          <View style={styles.typeToggleRow}>
            <Pressable
              onPress={() => setDraftType('expense')}
              style={[
                styles.typeBtn,
                draftType === 'expense' && styles.typeBtnExpenseActive,
              ]}
            >
              <Text
                style={[
                  styles.typeBtnText,
                  draftType === 'expense' && styles.typeBtnExpenseTextActive,
                ]}
              >
                Pengeluaran
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setDraftType('income')}
              style={[
                styles.typeBtn,
                draftType === 'income' && styles.typeBtnIncomeActive,
              ]}
            >
              <Text
                style={[
                  styles.typeBtnText,
                  draftType === 'income' && styles.typeBtnIncomeTextActive,
                ]}
              >
                Pemasukan
              </Text>
            </Pressable>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.catScroll}
            contentContainerStyle={styles.catScrollContent}
          >
            {CATEGORY_LIST.map((cat) => {
              const active = draftCategory === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setDraftCategory(cat.id)}
                  style={[styles.catChip, active && styles.catChipActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <CategoryIcon
                    category={cat.id}
                    size={14}
                    color={active ? COLORS.inkOnDark : COLORS.pineDeep}
                  />
                  <Text
                    style={[
                      styles.catChipText,
                      active && styles.catChipTextActive,
                      { fontSize: scaledFont(12, effectiveFontScale) },
                    ]}
                  >
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {editError ? <Text style={styles.errorText}>{editError}</Text> : null}
          <View style={styles.editActions}>
            <Pressable
              onPress={() => setEditing(false)}
              style={[styles.ignoreBtn, styles.flexBtn]}
            >
              <Text style={styles.ignoreText}>Batal</Text>
            </Pressable>
            <Pressable
              onPress={handleSaveEdit}
              style={[styles.confirmBtn, styles.flexBtn]}
            >
              <Text style={styles.confirmText}>Simpan & Konfirmasi</Text>
            </Pressable>
          </View>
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
                { fontSize: scaledFont(13, effectiveFontScale) },
              ]}
            >
              {isCrossDay ? 'Masuk kuota hari ini' : 'Konfirmasi'}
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
                { fontSize: scaledFont(13, effectiveFontScale) },
              ]}
            >
              Abaikan
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surfaceWhite,
    borderColor: COLORS.borderSage,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  topLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  pendingPill: {
    backgroundColor: COLORS.matchaSoft,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  pendingPillText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.stateNormalText,
  },
  appLabel: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkPrimary,
    flexShrink: 1,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  categoryBadgeText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
  },
  dateBadge: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  dateBadgeText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  overflowBtn: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -SPACING.sm,
  },
  amountText: {
    fontFamily: FONTS.bodyBold,
    color: COLORS.inkPrimary,
  },
  snippet: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  menuBox: {
    backgroundColor: COLORS.sageCanvas,
    borderColor: COLORS.borderSage,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.xs,
    gap: 2,
  },
  menuItem: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    justifyContent: 'center',
  },
  menuItemText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkPrimary,
  },
  menuMuteText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateDepletedText,
  },
  actionsRow: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  flexBtn: {
    flex: 1,
  },
  confirmBtn: {
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  confirmText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkOnDark,
    textAlign: 'center',
  },
  ignoreBtn: {
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  ignoreText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkPrimary,
    textAlign: 'center',
  },
  editPanel: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  editInput: {
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    color: COLORS.inkPrimary,
    backgroundColor: COLORS.sageCanvas,
    fontFamily: FONTS.bodySemiBold,
    fontSize: 16,
  },
  typeToggleRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  typeBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeBtnExpenseActive: {
    backgroundColor: COLORS.pineDeep,
    borderColor: COLORS.pineDeep,
  },
  typeBtnIncomeActive: {
    backgroundColor: COLORS.matchaSoft,
    borderColor: COLORS.matchaEdge,
  },
  typeBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkSecondary,
    fontSize: 13,
  },
  typeBtnExpenseTextActive: {
    color: COLORS.inkOnDark,
  },
  typeBtnIncomeTextActive: {
    color: COLORS.stateNormalText,
  },
  catScroll: {
    width: '100%',
    alignSelf: 'stretch',
  },
  catScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  catChip: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceWhite,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  catChipActive: {
    backgroundColor: COLORS.pineDeep,
    borderColor: COLORS.pineDeep,
  },
  catChipText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
  },
  catChipTextActive: {
    color: COLORS.inkOnDark,
  },
  editActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  errorText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateDepletedText,
    fontSize: 12,
  },
});
