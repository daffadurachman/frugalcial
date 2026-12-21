import React, { useContext, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Camera, Check, ImagePlus, Trash2, X } from 'lucide-react-native';
import { formatIdr } from '../../domain/idr';
import {
  pickTransactionImage,
  type ImagePickResult,
} from './imageAttachment';
import {
  buildValidatedTransactionAllocations,
  computeEqualAllocations,
  validateCustomAllocations,
} from '../../splitBill/calculator';
import type {
  SplitBillParticipant,
  SplitBillTransaction,
  SplitBillTransactionInput,
  SplitMethod,
} from '../../splitBill/types';
import { MIN_TOUCH_TARGET, scaledFont } from '../../ui/accessibility';
import {
  COLORS,
  ELEVATION,
  FONTS,
  RADIUS,
  SPACING,
  TABULAR_NUMS,
} from '../../ui/theme';

export interface SplitBillTransactionModalProps {
  readonly visible: boolean;
  readonly participants: readonly SplitBillParticipant[];
  readonly editingTransaction: SplitBillTransaction | null;
  readonly fontScale: number;
  readonly onPickImage?: (options: {
    readonly capture: boolean;
  }) => Promise<ImagePickResult>;
  readonly onClose: () => void;
  readonly onSave: (
    input: SplitBillTransactionInput
  ) => Promise<{ readonly ok: boolean; readonly error?: string }>;
}

function parseSignedIntegerInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/\./g, '');
  if (!cleaned) return 0;
  if (!/^-?\d+$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function SplitBillTransactionModal({
  visible,
  participants,
  editingTransaction,
  fontScale,
  onPickImage = pickTransactionImage,
  onClose,
  onSave,
}: SplitBillTransactionModalProps) {
  const { width } = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const isWide = width >= 768;

  const [name, setName] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [payerId, setPayerId] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('equal');
  const [customRawMap, setCustomRawMap] = useState<Record<string, string>>({});
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setErrorMsg(null);
    setImageError(null);
    setSaving(false);

    if (editingTransaction) {
      setName(editingTransaction.name);
      setAmountRaw(String(editingTransaction.amount));
      setPayerId(editingTransaction.payerId);
      setSelectedIds([...editingTransaction.participantIds]);
      setSplitMethod(editingTransaction.splitMethod);
      setImageUri(editingTransaction.imageUri ?? null);
      const nextCustom: Record<string, string> = {};
      for (const alloc of editingTransaction.allocations) {
        nextCustom[alloc.participantId] = String(alloc.amount);
      }
      setCustomRawMap(nextCustom);
    } else {
      setName('');
      setAmountRaw('');
      setPayerId(participants[0]?.id ?? '');
      // Requirement: do NOT auto-select everyone as participants.
      setSelectedIds([]);
      setSplitMethod('equal');
      setCustomRawMap({});
      setImageUri(null);
    }
  }, [editingTransaction, participants, visible]);

  const parsedAmount = useMemo(() => {
    const cleaned = amountRaw.trim().replace(/\./g, '');
    if (!cleaned || !/^\d+$/.test(cleaned)) return 0;
    const val = Number(cleaned);
    return Number.isSafeInteger(val) ? val : 0;
  }, [amountRaw]);

  const equalPreview = useMemo(() => {
    if (
      splitMethod !== 'equal' ||
      parsedAmount <= 0 ||
      selectedIds.length === 0
    ) {
      return null;
    }
    try {
      const allocations = computeEqualAllocations(parsedAmount, selectedIds);
      return new Map(allocations.map((a) => [a.participantId, a.amount]));
    } catch {
      return null;
    }
  }, [parsedAmount, selectedIds, splitMethod]);

  const customPreview = useMemo(() => {
    if (splitMethod !== 'custom' || selectedIds.length === 0) {
      return null;
    }
    const numericMap: Record<string, number> = {};
    for (const id of selectedIds) {
      const parsed = parseSignedIntegerInput(customRawMap[id] ?? '');
      if (parsed === null) {
        return {
          valid: false,
          sum: 0,
          diff: parsedAmount,
          error: 'Nominal bagian setiap peserta harus bilangan bulat non-negatif.',
        };
      }
      numericMap[id] = parsed;
    }
    return validateCustomAllocations(parsedAmount, selectedIds, numericMap);
  }, [customRawMap, parsedAmount, selectedIds, splitMethod]);

  function toggleParticipant(id: string) {
    setErrorMsg(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSelectImage(capture: boolean) {
    setImageError(null);
    const res = await onPickImage({ capture });
    if (res.cancelled) return;
    if (!res.ok || !res.dataUrl) {
      setImageError(res.error ?? 'Gagal memuat gambar.');
      return;
    }
    setImageUri(res.dataUrl);
  }

  async function handleSubmit() {
    setErrorMsg(null);

    const parsedPositiveAmount = parseSignedIntegerInput(amountRaw);
    if (parsedPositiveAmount === null || parsedPositiveAmount <= 0) {
      setErrorMsg('Masukkan nominal transaksi bilangan bulat lebih dari Rp0.');
      return;
    }

    const customAllocations: Record<string, number> = {};
    if (splitMethod === 'custom') {
      for (const id of selectedIds) {
        const val = parseSignedIntegerInput(customRawMap[id] ?? '');
        if (val === null) {
          setErrorMsg(
            'Nominal bagian setiap peserta harus bilangan bulat non-negatif.'
          );
          return;
        }
        customAllocations[id] = val;
      }
    }

    const input: SplitBillTransactionInput = {
      name,
      amount: parsedPositiveAmount,
      payerId,
      participantIds: selectedIds,
      splitMethod,
      customAllocations: splitMethod === 'custom' ? customAllocations : undefined,
      imageUri,
    };

    const precheck = buildValidatedTransactionAllocations(input, participants);
    if (!precheck.valid) {
      setErrorMsg(precheck.error ?? 'Periksa kembali data transaksi.');
      return;
    }

    setSaving(true);
    try {
      const res = await onSave(input);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Gagal menyimpan transaksi.');
        setSaving(false);
        return;
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan transaksi.'
      );
      setSaving(false);
    }
  }

  const participantById = useMemo(
    () => new Map(participants.map((p) => [p.id, p])),
    [participants]
  );

  return (
    <Modal
      visible={visible}
      animationType={Platform.OS === 'web' ? 'fade' : 'slide'}
      transparent
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, isWide && styles.backdropWide]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Tutup form transaksi split bill"
        />

        <View
          testID="split-bill-tx-modal"
          style={[
            styles.sheet,
            isWide ? styles.sheetWide : styles.sheetMobile,
            { paddingBottom: Math.max(SPACING.xl, insets.bottom + SPACING.md) },
          ]}
        >
          <View style={styles.headerRow}>
            <Text style={[styles.title, { fontSize: scaledFont(18, fontScale) }]}>
              {editingTransaction ? 'Edit Transaksi' : 'Tambah Transaksi'}
            </Text>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Tutup modal"
            >
              <X size={20} color={COLORS.inkSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.formScroll}
            contentContainerStyle={styles.formContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { fontSize: scaledFont(12, fontScale) }]}>
                Nama Transaksi
              </Text>
              <TextInput
                testID="sb-tx-name-input"
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  setErrorMsg(null);
                }}
                placeholder="Contoh: Makan Malam, Kopi, Bensin"
                placeholderTextColor={COLORS.neutral}
                style={[styles.input, { fontSize: scaledFont(14, fontScale) }]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, { fontSize: scaledFont(12, fontScale) }]}>
                  Nominal (IDR)
                </Text>
                {parsedAmount > 0 ? (
                  <Text
                    style={[
                      styles.amountPreview,
                      TABULAR_NUMS,
                      { fontSize: scaledFont(12, fontScale) },
                    ]}
                  >
                    {formatIdr(parsedAmount)}
                  </Text>
                ) : null}
              </View>
              <TextInput
                testID="sb-tx-amount-input"
                value={amountRaw}
                onChangeText={(text) => {
                  setAmountRaw(text);
                  setErrorMsg(null);
                }}
                placeholder="Contoh: 120000"
                placeholderTextColor={COLORS.neutral}
                keyboardType="numeric"
                style={[
                  styles.input,
                  TABULAR_NUMS,
                  { fontSize: scaledFont(15, fontScale) },
                ]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { fontSize: scaledFont(12, fontScale) }]}>
                Dibayar Oleh (Payer)
              </Text>
              <Text style={[styles.hint, { fontSize: scaledFont(11, fontScale) }]}>
                Pembayar tidak harus ikut patungan di transaksi ini.
              </Text>
              <View style={styles.chipWrap}>
                {participants.map((p) => {
                  const selected = payerId === p.id;
                  return (
                    <Pressable
                      key={p.id}
                      testID={`sb-payer-${p.name}`}
                      onPress={() => {
                        setPayerId(p.id);
                        setErrorMsg(null);
                      }}
                      style={[styles.chip, selected && styles.chipSelected]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.chipTextSelected,
                          { fontSize: scaledFont(13, fontScale) },
                        ]}
                      >
                        {p.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, { fontSize: scaledFont(12, fontScale) }]}>
                  Peserta yang Ikut Ditagih ({selectedIds.length}/{participants.length})
                </Text>
                <Pressable
                  onPress={() => {
                    setErrorMsg(null);
                    if (selectedIds.length === participants.length) {
                      setSelectedIds([]);
                    } else {
                      setSelectedIds(participants.map((p) => p.id));
                    }
                  }}
                  style={styles.inlineLinkBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.inlineLinkText}>
                    {selectedIds.length === participants.length
                      ? 'Kosongkan'
                      : 'Pilih Semua'}
                  </Text>
                </Pressable>
              </View>
              <Text style={[styles.hint, { fontSize: scaledFont(11, fontScale) }]}>
                Peserta yang tidak dipilih tidak akan dibebani biaya transaksi ini.
              </Text>
              <View style={styles.chipWrap}>
                {participants.map((p) => {
                  const checked = selectedIds.includes(p.id);
                  return (
                    <Pressable
                      key={p.id}
                      testID={`sb-part-${p.name}`}
                      onPress={() => toggleParticipant(p.id)}
                      style={[styles.chip, checked && styles.chipSelected]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                    >
                      {checked ? (
                        <Check size={14} color={COLORS.pineDeep} strokeWidth={2.5} />
                      ) : null}
                      <Text
                        style={[
                          styles.chipText,
                          checked && styles.chipTextSelected,
                          { fontSize: scaledFont(13, fontScale) },
                        ]}
                      >
                        {p.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { fontSize: scaledFont(12, fontScale) }]}>
                Metode Pembagian
              </Text>
              <View style={styles.segmentRow}>
                <Pressable
                  testID="sb-method-equal"
                  onPress={() => {
                    setSplitMethod('equal');
                    setErrorMsg(null);
                  }}
                  style={[
                    styles.segmentBtn,
                    splitMethod === 'equal' && styles.segmentBtnActive,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: splitMethod === 'equal' }}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      splitMethod === 'equal' && styles.segmentTextActive,
                      { fontSize: scaledFont(13, fontScale) },
                    ]}
                  >
                    Bagi Rata
                  </Text>
                </Pressable>

                <Pressable
                  testID="sb-method-custom"
                  onPress={() => {
                    setSplitMethod('custom');
                    setErrorMsg(null);
                  }}
                  style={[
                    styles.segmentBtn,
                    splitMethod === 'custom' && styles.segmentBtnActive,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: splitMethod === 'custom' }}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      splitMethod === 'custom' && styles.segmentTextActive,
                      { fontSize: scaledFont(13, fontScale) },
                    ]}
                  >
                    Nominal Custom
                  </Text>
                </Pressable>
              </View>
            </View>

            {splitMethod === 'equal' && selectedIds.length > 0 ? (
              <View style={styles.allocationCard}>
                <Text
                  style={[styles.allocTitle, { fontSize: scaledFont(12, fontScale) }]}
                >
                  Pratinjau Bagian Rata
                </Text>
                {equalPreview ? (
                  selectedIds.map((id) => {
                    const person = participantById.get(id);
                    const share = equalPreview.get(id) ?? 0;
                    return (
                      <View key={id} style={styles.allocRow}>
                        <Text
                          style={[
                            styles.allocName,
                            { fontSize: scaledFont(13, fontScale) },
                          ]}
                        >
                          {person?.name ?? id}
                        </Text>
                        <Text
                          style={[
                            styles.allocVal,
                            TABULAR_NUMS,
                            { fontSize: scaledFont(13, fontScale) },
                          ]}
                        >
                          {formatIdr(share)}
                        </Text>
                      </View>
                    );
                  })
                ) : (
                  <Text
                    style={[styles.hint, { fontSize: scaledFont(12, fontScale) }]}
                  >
                    Masukkan nominal transaksi untuk melihat rincian bagi rata.
                  </Text>
                )}
              </View>
            ) : null}

            {splitMethod === 'custom' && selectedIds.length > 0 ? (
              <View style={styles.allocationCard}>
                <View style={styles.labelRow}>
                  <Text
                    style={[
                      styles.allocTitle,
                      { fontSize: scaledFont(12, fontScale) },
                    ]}
                  >
                    Isi Nominal Tiap Peserta
                  </Text>
                  {customPreview ? (
                    <View
                      style={[
                        styles.diffBadge,
                        customPreview.valid
                          ? styles.diffBadgeOk
                          : styles.diffBadgeWarn,
                      ]}
                    >
                      <Text
                        style={[
                          styles.diffBadgeText,
                          TABULAR_NUMS,
                          customPreview.valid
                            ? styles.diffBadgeTextOk
                            : styles.diffBadgeTextWarn,
                          { fontSize: scaledFont(11, fontScale) },
                        ]}
                      >
                        {customPreview.valid
                          ? 'Total Pas'
                          : customPreview.error
                          ? customPreview.diff > 0
                            ? `Kurang ${formatIdr(customPreview.diff)}`
                            : customPreview.diff < 0
                            ? `Lebih ${formatIdr(Math.abs(customPreview.diff))}`
                            : 'Tidak Valid'
                          : 'Belum Sesuai'}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {selectedIds.map((id) => {
                  const person = participantById.get(id);
                  return (
                    <View key={id} style={styles.customRow}>
                      <Text
                        style={[
                          styles.customName,
                          { fontSize: scaledFont(13, fontScale) },
                        ]}
                        numberOfLines={1}
                      >
                        {person?.name ?? id}
                      </Text>
                      <TextInput
                        testID={`sb-custom-alloc-${person?.name ?? id}`}
                        value={customRawMap[id] ?? ''}
                        onChangeText={(text) => {
                          setCustomRawMap((prev) => ({ ...prev, [id]: text }));
                          setErrorMsg(null);
                        }}
                        placeholder="0"
                        placeholderTextColor={COLORS.neutral}
                        keyboardType="numeric"
                        style={[
                          styles.customInput,
                          TABULAR_NUMS,
                          { fontSize: scaledFont(14, fontScale) },
                        ]}
                      />
                    </View>
                  );
                })}
              </View>
            ) : null}

            {errorMsg ? (
              <View testID="sb-tx-error" style={styles.errorBox}>
                <Text
                  style={[
                    styles.errorText,
                    { fontSize: scaledFont(13, fontScale) },
                  ]}
                >
                  {errorMsg}
                </Text>
              </View>
            ) : null}

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { fontSize: scaledFont(12, fontScale) }]}>
                Lampiran Foto / Struk (Opsional)
              </Text>

              {imageUri ? (
                <View style={styles.imagePreviewCard}>
                  <Image
                    testID="sb-tx-image-preview"
                    source={{ uri: imageUri }}
                    style={styles.imagePreview}
                    resizeMode="cover"
                    accessibilityLabel="Pratinjau foto transaksi"
                  />
                  <View style={styles.imageActionsRow}>
                    <Pressable
                      testID="sb-tx-take-photo-btn"
                      onPress={() => void handleSelectImage(true)}
                      style={styles.imageActionBtn}
                      accessibilityRole="button"
                    >
                      <Camera size={15} color={COLORS.pineDeep} />
                      <Text
                        style={[
                          styles.imageActionText,
                          { fontSize: scaledFont(12, fontScale) },
                        ]}
                      >
                        Ambil Ulang
                      </Text>
                    </Pressable>
                    <Pressable
                      testID="sb-tx-choose-gallery-btn"
                      onPress={() => void handleSelectImage(false)}
                      style={styles.imageActionBtn}
                      accessibilityRole="button"
                    >
                      <ImagePlus size={15} color={COLORS.pineDeep} />
                      <Text
                        style={[
                          styles.imageActionText,
                          { fontSize: scaledFont(12, fontScale) },
                        ]}
                      >
                        Ganti Galeri
                      </Text>
                    </Pressable>
                    <Pressable
                      testID="sb-tx-remove-image-btn"
                      onPress={() => {
                        setImageUri(null);
                        setImageError(null);
                      }}
                      style={[styles.imageActionBtn, styles.imageRemoveBtn]}
                      accessibilityRole="button"
                      accessibilityLabel="Hapus foto transaksi"
                    >
                      <Trash2 size={15} color={COLORS.stateDepletedText} />
                      <Text
                        style={[
                          styles.imageRemoveText,
                          { fontSize: scaledFont(12, fontScale) },
                        ]}
                      >
                        Hapus
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={styles.imagePickerRow}>
                  <Pressable
                    testID="sb-tx-take-photo-btn"
                    onPress={() => void handleSelectImage(true)}
                    style={styles.imagePickerBtn}
                    accessibilityRole="button"
                  >
                    <Camera size={16} color={COLORS.pineDeep} />
                    <Text
                      style={[
                        styles.imagePickerText,
                        { fontSize: scaledFont(13, fontScale) },
                      ]}
                    >
                      Ambil Foto
                    </Text>
                  </Pressable>
                  <Pressable
                    testID="sb-tx-choose-gallery-btn"
                    onPress={() => void handleSelectImage(false)}
                    style={styles.imagePickerBtn}
                    accessibilityRole="button"
                  >
                    <ImagePlus size={16} color={COLORS.pineDeep} />
                    <Text
                      style={[
                        styles.imagePickerText,
                        { fontSize: scaledFont(13, fontScale) },
                      ]}
                    >
                      Pilih dari Galeri
                    </Text>
                  </Pressable>
                </View>
              )}

              {imageError ? (
                <View testID="sb-tx-image-error" style={styles.errorBox}>
                  <Text
                    style={[
                      styles.errorText,
                      { fontSize: scaledFont(12, fontScale) },
                    ]}
                  >
                    {imageError}
                  </Text>
                </View>
              ) : null}
            </View>
          </ScrollView>

          <View style={styles.footerRow}>
            <Pressable
              onPress={onClose}
              style={styles.cancelBtn}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.cancelBtnText,
                  { fontSize: scaledFont(14, fontScale) },
                ]}
              >
                Batal
              </Text>
            </Pressable>

            <Pressable
              testID="sb-tx-save-btn"
              onPress={() => void handleSubmit()}
              disabled={saving}
              style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.saveBtnText,
                  { fontSize: scaledFont(14, fontScale) },
                ]}
              >
                {saving
                  ? 'Menyimpan...'
                  : editingTransaction
                  ? 'Simpan Perubahan'
                  : 'Simpan Transaksi'}
              </Text>
            </Pressable>
          </View>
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
  },
  backdropWide: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  sheet: {
    backgroundColor: COLORS.surfaceWhite,
    borderColor: COLORS.borderSage,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: SPACING.md,
    ...ELEVATION.overlay,
  },
  sheetMobile: {
    maxHeight: '90%',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
  },
  sheetWide: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    borderRadius: RADIUS.xl,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkPrimary,
  },
  closeBtn: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formScroll: {
    flexGrow: 0,
  },
  formContent: {
    gap: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  fieldGroup: {
    gap: SPACING.xs,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  label: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkPrimary,
  },
  hint: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  amountPreview: {
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.stateNormalText,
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
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  chip: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  chipSelected: {
    backgroundColor: COLORS.matchaSoft,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkSecondary,
  },
  chipTextSelected: {
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.pineDeep,
  },
  inlineLinkBtn: {
    minHeight: 32,
    paddingHorizontal: SPACING.sm,
    justifyContent: 'center',
  },
  inlineLinkText: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 12,
    color: COLORS.secondary,
  },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.pill,
    padding: 4,
    gap: SPACING.xs,
  },
  segmentBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
  },
  segmentText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkSecondary,
  },
  segmentTextActive: {
    color: COLORS.pineDeep,
  },
  allocationCard: {
    backgroundColor: COLORS.sageCanvas,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  allocTitle: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkPrimary,
  },
  allocRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  allocName: {
    fontFamily: FONTS.bodyRegular,
    color: COLORS.inkSecondary,
  },
  allocVal: {
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.inkPrimary,
  },
  diffBadge: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
  },
  diffBadgeOk: {
    backgroundColor: COLORS.stateNormalBg,
  },
  diffBadgeWarn: {
    backgroundColor: COLORS.stateCautionBg,
  },
  diffBadgeText: {
    fontFamily: FONTS.headingSemiBold,
  },
  diffBadgeTextOk: {
    color: COLORS.stateNormalText,
  },
  diffBadgeTextWarn: {
    color: COLORS.stateCautionText,
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  customName: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    color: COLORS.inkPrimary,
  },
  customInput: {
    width: 140,
    minHeight: MIN_TOUCH_TARGET,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    textAlign: 'right',
    fontFamily: FONTS.bodySemiBold,
    color: COLORS.inkPrimary,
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
  imagePickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  imagePickerBtn: {
    flex: 1,
    minWidth: 140,
    minHeight: MIN_TOUCH_TARGET,
    backgroundColor: COLORS.matchaSoft,
    borderWidth: 1,
    borderColor: COLORS.matchaEdge,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  imagePickerText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
  },
  imagePreviewCard: {
    backgroundColor: COLORS.sageCanvas,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    gap: SPACING.sm,
  },
  imagePreview: {
    width: '100%',
    height: 180,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
  },
  imageActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  imageActionBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  imageActionText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.pineDeep,
  },
  imageRemoveBtn: {
    backgroundColor: COLORS.stateDepletedBg,
    borderColor: COLORS.stateDepletedBg,
  },
  imageRemoveText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.stateDepletedText,
  },
  footerRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  cancelBtn: {
    minHeight: 48,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontFamily: FONTS.headingSemiBold,
    color: COLORS.inkSecondary,
  },
  saveBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    fontFamily: FONTS.headingBold,
    color: COLORS.inkOnDark,
  },
});
