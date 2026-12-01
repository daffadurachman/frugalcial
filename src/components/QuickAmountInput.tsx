import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatIdr } from '../domain/idr';
import { MIN_TOUCH_TARGET, scaledFont } from '../ui/accessibility';
import { COLORS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

const QUICK_CHIPS = [
  { label: '+5rb', delta: 5_000 },
  { label: '+10rb', delta: 10_000 },
  { label: '+15rb', delta: 15_000 },
  { label: '+25rb', delta: 25_000 },
  { label: '+50rb', delta: 50_000 },
] as const;

export interface QuickAmountInputProps {
  readonly value: string;
  readonly onChangeValue: (nextDigits: string) => void;
  readonly fontScale: number;
}

export function QuickAmountInput({
  value,
  onChangeValue,
  fontScale,
}: QuickAmountInputProps) {
  const numericValue = Number(value.replace(/\D/g, '')) || 0;

  function handleChipPress(delta: number) {
    const next = numericValue + delta;
    onChangeValue(String(next));
  }

  return (
    <View style={styles.container}>
      <TextInput
        value={value}
        onChangeText={(text) => onChangeValue(text.replace(/\D/g, ''))}
        keyboardType="number-pad"
        placeholder="0"
        placeholderTextColor={COLORS.textMuted}
        accessibilityLabel="Nominal IDR"
        style={[
          styles.input,
          TABULAR_NUMS,
          { fontSize: scaledFont(24, fontScale) },
        ]}
      />
      <Text
        style={[
          styles.preview,
          TABULAR_NUMS,
          { fontSize: scaledFont(13, fontScale) },
        ]}
      >
        {formatIdr(numericValue)}
      </Text>

      <View style={styles.chipsRow}>
        {QUICK_CHIPS.map((chip) => (
          <Pressable
            key={chip.label}
            onPress={() => handleChipPress(chip.delta)}
            style={styles.chip}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.chipText,
                TABULAR_NUMS,
                { fontSize: scaledFont(13, fontScale) },
              ]}
            >
              {chip.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.sm,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgSurface,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  preview: {
    color: COLORS.textSecondary,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  chip: {
    minHeight: MIN_TOUCH_TARGET,
    minWidth: 56,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
});
