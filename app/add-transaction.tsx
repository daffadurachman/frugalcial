import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { QuickAmountInput } from '../src/components/QuickAmountInput';
import { parseIdrAmount } from '../src/domain/idr';
import {
  asTransactionId,
  type TransactionCategory,
  type TransactionType,
} from '../src/domain/types';
import { useLedger } from '../src/ui/LedgerProvider';
import { computeEffectiveFontScale, MIN_TOUCH_TARGET } from '../src/ui/accessibility';
import { COLORS, RADIUS, SPACING } from '../src/ui/theme';

const CATEGORIES: readonly TransactionCategory[] = [
  'jajan',
  'makan',
  'transport',
  'tagihan',
  'lainnya',
];

export interface AddTransactionScreenProps {
  readonly onSaved?: () => void;
  readonly editTransactionId?: string;
}

export default function AddTransactionScreen({
  onSaved,
  editTransactionId,
}: AddTransactionScreenProps) {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const targetId = editTransactionId ?? params.id ?? null;

  const { fontScale: osScale } = useWindowDimensions();
  const {
    isReady,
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

  const [amountDigits, setAmountDigits] = useState('');
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [category, setCategory] = useState<TransactionCategory>('jajan');
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pastDayNotice, setPastDayNotice] = useState(false);
  const [saving, setSaving] = useState(false);
  const loadedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isReady || !targetId) return;
    if (loadedIdRef.current === targetId) return;
    loadedIdRef.current = targetId;
    let cancelled = false;
    void getTransactionById(asTransactionId(targetId)).then((match) => {
      if (cancelled || !match) return;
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

  async function handleSave() {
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
      if (onSaved) {
        onSaved();
      } else {
        router.back();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error && parsedNum > 0
          ? err.message
          : 'Masukkan nominal lebih dari Rp0.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!targetId) return;
    try {
      setErrorMsg(null);
      setSaving(true);
      const res = await deleteTransaction(asTransactionId(targetId));
      if (res.pastDayWarning) {
        setPastDayNotice(true);
        return;
      }
      if (onSaved) {
        onSaved();
      } else {
        router.back();
      }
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

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.sheet}>
        <View style={styles.row}>
          <Pressable
            onPress={() => setTxType('expense')}
            style={[styles.toggleBtn, txType === 'expense' && styles.toggleActive]}
          >
            <Text
              style={[
                styles.toggleText,
                txType === 'expense' && styles.toggleTextActive,
              ]}
            >
              Pengeluaran
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTxType('income')}
            style={[styles.toggleBtn, txType === 'income' && styles.toggleActive]}
          >
            <Text
              style={[
                styles.toggleText,
                txType === 'income' && styles.toggleTextActive,
              ]}
            >
              Pemasukan
            </Text>
          </Pressable>
        </View>

        <QuickAmountInput
          value={amountDigits}
          onChangeValue={(v) => {
            setAmountDigits(v);
            setErrorMsg(null);
          }}
          fontScale={effectiveScale}
        />

        <View style={styles.chipsRow}>
          {CATEGORIES.map((cat) => (
            <Pressable
              key={cat}
              onPress={() => setCategory(cat)}
              style={[styles.catChip, category === cat && styles.catChipActive]}
            >
              <Text
                style={[
                  styles.catText,
                  category === cat && styles.catTextActive,
                ]}
              >
                {cat}
              </Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Catatan singkat (opsional)"
          placeholderTextColor={COLORS.textMuted}
          style={styles.noteInput}
        />

        {pastDayNotice ? (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>
              Data riwayat diperbarui. Safe Savings dan rollover hari sebelumnya tidak diubah otomatis (atur manual di Analitik).
            </Text>
          </View>
        ) : null}

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        <Pressable
          onPress={handleSave}
          disabled={saving || parsedNum <= 0}
          style={[styles.saveBtn, (saving || parsedNum <= 0) && { opacity: 0.55 }]}
          accessibilityRole="button"
        >
          <Text style={styles.saveBtnText}>Simpan Transaksi</Text>
        </Pressable>

        {targetId ? (
          <Pressable onPress={handleDelete} style={styles.deleteBtn}>
            <Text style={styles.deleteBtnText}>Hapus Transaksi</Text>
          </Pressable>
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
    flexGrow: 1,
    padding: SPACING.lg,
    backgroundColor: COLORS.bgCanvas,
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    backgroundColor: COLORS.bgSurface,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  toggleBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleActive: {
    backgroundColor: COLORS.accentSurface,
    borderColor: COLORS.accent,
  },
  toggleText: {
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  toggleTextActive: {
    color: COLORS.accent,
    fontWeight: '600',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  catChip: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.bgSubtle,
    justifyContent: 'center',
  },
  catChipActive: {
    backgroundColor: COLORS.textPrimary,
    borderColor: COLORS.textPrimary,
  },
  catText: {
    color: COLORS.textPrimary,
    fontSize: 13,
  },
  catTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  noteInput: {
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    color: COLORS.textPrimary,
  },
  noticeBox: {
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.sm,
    padding: SPACING.md,
  },
  noticeText: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  muted: {
    color: COLORS.textMuted,
  },
  errorText: {
    color: '#991B1B',
    fontSize: 13,
  },
  saveBtn: {
    minHeight: 48,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 15,
  },
  deleteBtn: {
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: {
    color: '#991B1B',
    fontWeight: '500',
  },
});
