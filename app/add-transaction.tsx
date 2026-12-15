import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Pencil, Trash2, X } from 'lucide-react-native';
import {
  applyKeypadDigit,
  NumericKeypad,
  shouldHandleKeypadKeyEvent,
  type KeypadKey,
} from '../src/components/NumericKeypad';
import { QuickAmountInput } from '../src/components/QuickAmountInput';
import { parseIdrAmount } from '../src/domain/idr';
import { TransactionCategorySchema } from '../src/domain/schemas';
import {
  asTransactionId,
  type TransactionCategory,
  type TransactionType,
} from '../src/domain/types';
import { useLedger } from '../src/ui/LedgerProvider';
import {
  computeEffectiveFontScale,
  MIN_TOUCH_TARGET,
  scaledFont,
} from '../src/ui/accessibility';
import { CATEGORY_LIST, CategoryIcon } from '../src/ui/categories';
import { COLORS, ELEVATION, FONTS, RADIUS, SPACING } from '../src/ui/theme';

export interface AddTransactionScreenProps {
  readonly onSaved?: () => void;
  readonly editTransactionId?: string;
}

export default function AddTransactionScreen({
  onSaved,
  editTransactionId,
}: AddTransactionScreenProps) {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id?: string;
    type?: string;
    presetAmount?: string;
    presetCategory?: string;
    presetNote?: string;
  }>();
  const targetId = editTransactionId ?? params.id ?? null;

  const { width, fontScale: osScale } = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const {
    isReady,
    snapshot,
    settings,
    getTransactionById,
    recordManualTransaction,
    updateTransaction,
    deleteTransaction,
  } = useLedger();

  const effectiveScale = computeEffectiveFontScale(
    osScale,
    settings?.font_scale ?? 'normal'
  );
  const isWide = width >= 768;

  const initialType: TransactionType =
    params.type === 'income' ? 'income' : 'expense';
  const parsedPresetCategory = TransactionCategorySchema.safeParse(
    params.presetCategory
  );
  const initialCategory: TransactionCategory = parsedPresetCategory.success
    ? parsedPresetCategory.data
    : 'jajan';
  const initialDigits =
    !targetId && params.presetAmount
      ? params.presetAmount.replace(/\D/g, '').replace(/^0+/, '')
      : '';
  const initialNote = !targetId && params.presetNote ? params.presetNote : '';

  const [amountDigits, setAmountDigits] = useState(initialDigits);
  const [txType, setTxType] = useState<TransactionType>(initialType);
  const [category, setCategory] = useState<TransactionCategory>(initialCategory);
  const [note, setNote] = useState(initialNote);
  const [noteFocused, setNoteFocused] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pastDayNotice, setPastDayNotice] = useState(false);
  const [pastDayDeleted, setPastDayDeleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const loadedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isReady || !targetId) return;
    if (loadedIdRef.current === targetId) return;
    let cancelled = false;
    void getTransactionById(asTransactionId(targetId)).then((match) => {
      if (cancelled || !match) return;
      loadedIdRef.current = targetId;
      setAmountDigits(String(match.amount));
      setTxType(match.type);
      setCategory(match.category);
      setNote(match.note ?? '');
    });
    return () => {
      cancelled = true;
    };
  }, [getTransactionById, isReady, targetId]);

  const parsedNum = Number(amountDigits.replace(/\D/g, '')) || 0;

  const closeScreen = useCallback(() => {
    if (onSaved) {
      onSaved();
      return;
    }
    const maybeRouter = router as unknown as {
      canGoBack?: () => boolean;
      back: () => void;
      replace: (href: string) => void;
    };
    if (typeof maybeRouter.canGoBack === 'function' && !maybeRouter.canGoBack()) {
      maybeRouter.replace('/(tabs)');
    } else {
      maybeRouter.back();
    }
  }, [onSaved, router]);

  const handleKeypadPress = useCallback((key: KeypadKey) => {
    setAmountDigits((prev) => applyKeypadDigit(prev, key));
    setErrorMsg(null);
  }, []);

  const handleSave = useCallback(async () => {
    try {
      const validAmount = parseIdrAmount(parsedNum);
      setErrorMsg(null);
      setSaving(true);
      if (targetId) {
        const res = await updateTransaction(asTransactionId(targetId), {
          amount: validAmount,
          type: txType,
          category,
          note: note.trim() || null,
        });
        if (res.pastDayWarning) {
          setPastDayNotice(true);
          return;
        }
      } else {
        await recordManualTransaction({
          amount: validAmount,
          type: txType,
          category,
          note: note.trim() || null,
        });
      }
      closeScreen();
    } catch (err) {
      setErrorMsg(
        err instanceof Error && parsedNum > 0
          ? err.message
          : 'Masukkan nominal lebih dari Rp0.'
      );
    } finally {
      setSaving(false);
    }
  }, [
    category,
    closeScreen,
    note,
    parsedNum,
    recordManualTransaction,
    targetId,
    txType,
    updateTransaction,
  ]);

  useEffect(() => {
    if (
      Platform.OS !== 'web' ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (noteFocused || pastDayDeleted) return;
      const target = e.target as { tagName?: string; isContentEditable?: boolean } | null;
      if (
        !shouldHandleKeypadKeyEvent({
          key: e.key,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          targetTagName: target?.tagName,
          targetIsContentEditable: Boolean(target?.isContentEditable),
        })
      ) {
        return;
      }
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleKeypadPress(e.key as KeypadKey);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeypadPress('backspace');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleKeypadPress('clear');
      } else if (e.key === 'Enter' && parsedNum > 0 && !saving) {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleKeypadPress,
    handleSave,
    noteFocused,
    parsedNum,
    pastDayDeleted,
    saving,
  ]);

  async function handleDelete() {
    if (!targetId || saving || pastDayDeleted) return;
    try {
      setErrorMsg(null);
      setSaving(true);
      const res = await deleteTransaction(asTransactionId(targetId));
      if (res.pastDayWarning) {
        setPastDayNotice(true);
        setPastDayDeleted(true);
        return;
      }
      closeScreen();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus transaksi.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (!isReady) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Memuat...</Text>
      </View>
    );
  }

  const hideKeypadForSoftKeyboard = Platform.OS !== 'web' && noteFocused;

  const ctaLabel = targetId
    ? 'Simpan Perubahan'
    : txType === 'income'
    ? 'Simpan Pemasukan'
    : 'Simpan Pengeluaran';

  return (
    <View
      style={[
        styles.page,
        isWide && styles.pageWide,
        {
          paddingTop: Math.max(SPACING.md, insets.top + SPACING.xs),
          paddingBottom: Math.max(SPACING.md, insets.bottom + SPACING.xs),
        },
      ]}
    >
      {isWide ? (
        <Pressable
          testID="add-tx-backdrop"
          style={StyleSheet.absoluteFill}
          onPress={closeScreen}
          accessibilityRole="button"
          accessibilityLabel="Tutup latar catat transaksi"
        />
      ) : null}
      <View
        testID="add-tx-sheet"
        style={[
          styles.sheet,
          isWide ? styles.sheetWide : styles.sheetCompact,
        ]}
      >
        <View style={styles.topBar}>
          {targetId && !pastDayDeleted ? (
            <Pressable
              onPress={() => void handleDelete()}
              disabled={saving}
              style={[styles.deleteIconBtn, saving && styles.saveBtnDisabled]}
              accessibilityRole="button"
              accessibilityLabel="Hapus transaksi"
            >
              <Trash2 size={18} strokeWidth={2} color={COLORS.stateDepletedText} />
            </Pressable>
          ) : (
            <View style={styles.topBarSpacer} />
          )}

          <View style={styles.segmentTrack} accessibilityRole="tablist">
            <Pressable
              testID="segment-expense"
              disabled={pastDayDeleted}
              onPress={() => setTxType('expense')}
              style={[
                styles.segmentBtn,
                txType === 'expense' && styles.segmentExpenseActive,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: txType === 'expense' }}
            >
              <Text
                style={[
                  styles.segmentText,
                  txType === 'expense' && styles.segmentExpenseTextActive,
                ]}
              >
                Pengeluaran
              </Text>
            </Pressable>
            <Pressable
              testID="segment-income"
              disabled={pastDayDeleted}
              onPress={() => setTxType('income')}
              style={[
                styles.segmentBtn,
                txType === 'income' && styles.segmentIncomeActive,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: txType === 'income' }}
            >
              <Text
                style={[
                  styles.segmentText,
                  txType === 'income' && styles.segmentIncomeTextActive,
                ]}
              >
                Pemasukan
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={closeScreen}
            style={styles.closeIconBtn}
            accessibilityRole="button"
            accessibilityLabel="Tutup catat transaksi"
          >
            <X size={18} strokeWidth={2.1} color={COLORS.pineDeep} />
          </Pressable>
        </View>

        <ScrollView
          testID="add-tx-scroll"
          style={isWide ? styles.middleScrollWide : styles.middleScrollCompact}
          contentContainerStyle={styles.middleBody}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <QuickAmountInput
            value={amountDigits}
            onChangeValue={(v) => {
              if (pastDayDeleted) return;
              setAmountDigits(v);
              setErrorMsg(null);
            }}
            fontScale={effectiveScale}
            quotaSnapshot={targetId ? null : snapshot}
            txType={txType}
            bleedHorizontal={!isWide}
          />

          {isWide ? (
            <View testID="category-scroll" style={styles.categoryWrapWide}>
              {CATEGORY_LIST.map((cat) => {
                const active = category === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    disabled={pastDayDeleted}
                    onPress={() => setCategory(cat.id)}
                    style={[styles.catChip, active && styles.catChipActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <CategoryIcon
                      category={cat.id}
                      size={16}
                      color={active ? COLORS.inkOnDark : COLORS.pineDeep}
                    />
                    <Text
                      style={[
                        styles.catText,
                        active && styles.catTextActive,
                        { fontSize: scaledFont(13, effectiveScale) },
                      ]}
                    >
                      {cat.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <ScrollView
              testID="category-scroll"
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.horizontalScrollBleed}
              contentContainerStyle={styles.categoryScrollBleed}
            >
              {CATEGORY_LIST.map((cat) => {
                const active = category === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    disabled={pastDayDeleted}
                    onPress={() => setCategory(cat.id)}
                    style={[styles.catChip, active && styles.catChipActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <CategoryIcon
                      category={cat.id}
                      size={16}
                      color={active ? COLORS.inkOnDark : COLORS.pineDeep}
                    />
                    <Text
                      style={[
                        styles.catText,
                        active && styles.catTextActive,
                        { fontSize: scaledFont(13, effectiveScale) },
                      ]}
                    >
                      {cat.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <View style={styles.noteWrap}>
            <Pencil size={15} strokeWidth={1.9} color={COLORS.inkSecondary} />
            <TextInput
              value={note}
              editable={!pastDayDeleted}
              onChangeText={setNote}
              onFocus={() => setNoteFocused(true)}
              onBlur={() => setNoteFocused(false)}
              returnKeyType="done"
              onSubmitEditing={() => setNoteFocused(false)}
              placeholder="Catatan singkat (opsional, mis. Es kopi)"
              placeholderTextColor={COLORS.inkSecondary}
              style={styles.noteInput}
            />
          </View>

          {pastDayNotice ? (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>
                {pastDayDeleted
                  ? 'Transaksi riwayat dihapus. Safe Savings dan rollover hari sebelumnya tidak diubah otomatis (atur manual di Analitik).'
                  : 'Data riwayat diperbarui. Safe Savings dan rollover hari sebelumnya tidak diubah otomatis (atur manual di Analitik).'}
              </Text>
            </View>
          ) : null}

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
        </ScrollView>

        <View style={styles.stickyFooter}>
          {!hideKeypadForSoftKeyboard && !pastDayDeleted ? (
            <NumericKeypad onKeyPress={handleKeypadPress} />
          ) : null}

          {pastDayDeleted ? (
            <Pressable
              onPress={closeScreen}
              style={styles.saveBtn}
              accessibilityRole="button"
            >
              <Text style={styles.saveBtnText}>Tutup</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => void handleSave()}
              disabled={saving || parsedNum <= 0}
              style={[
                styles.saveBtn,
                (saving || parsedNum <= 0) && styles.saveBtnDisabled,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.saveBtnText}>{ctaLabel}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.sageCanvas,
  },
  page: {
    flex: 1,
    backgroundColor: COLORS.sageCanvas,
    paddingHorizontal: SPACING.lg,
  },
  pageWide: {
    backgroundColor: COLORS.overlayScrim,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xxl,
  },
  sheet: {
    width: '100%',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  sheetCompact: {
    flex: 1,
  },
  sheetWide: {
    flexGrow: 0,
    flexShrink: 1,
    flexBasis: 'auto',
    maxWidth: 440,
    maxHeight: '92%',
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.xl,
    ...ELEVATION.overlay,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexShrink: 0,
  },
  topBarSpacer: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
  },
  deleteIconBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.stateDepletedBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIconBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentTrack: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.pill,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segmentExpenseActive: {
    backgroundColor: COLORS.pineDeep,
    borderColor: COLORS.pineDeep,
  },
  segmentIncomeActive: {
    backgroundColor: COLORS.matchaSoft,
    borderColor: COLORS.matchaEdge,
  },
  segmentText: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 13,
    color: COLORS.inkSecondary,
  },
  segmentExpenseTextActive: {
    color: COLORS.inkOnDark,
  },
  segmentIncomeTextActive: {
    color: COLORS.stateNormalText,
  },
  middleScrollCompact: {
    flex: 1,
    width: '100%',
  },
  middleScrollWide: {
    flexGrow: 0,
    flexShrink: 1,
    width: '100%',
  },
  horizontalScrollBleed: {
    width: 'auto',
    alignSelf: 'stretch',
    marginHorizontal: -SPACING.lg,
  },
  middleBody: {
    gap: SPACING.md,
    alignItems: 'center',
    paddingBottom: SPACING.sm,
  },
  categoryScrollBleed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
  },
  categoryWrapWide: {
    width: '100%',
    alignSelf: 'stretch',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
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
    gap: 6,
  },
  catChipActive: {
    backgroundColor: COLORS.pineDeep,
    borderColor: COLORS.pineDeep,
  },
  catText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
  },
  catTextActive: {
    color: COLORS.inkOnDark,
  },
  noteWrap: {
    width: '100%',
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    backgroundColor: COLORS.surfaceWhite,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  noteInput: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
    color: COLORS.inkPrimary,
  },
  noticeBox: {
    width: '100%',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  noticeText: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
    fontSize: 12,
  },
  muted: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  errorText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.stateDepletedText,
    fontSize: 13,
  },
  stickyFooter: {
    width: '100%',
    gap: SPACING.md,
    flexShrink: 0,
  },
  saveBtn: {
    minHeight: 52,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },
  saveBtnDisabled: {
    opacity: 0.45,
  },
  saveBtnText: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkOnDark,
    fontSize: 15,
  },
});
