import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Delete } from 'lucide-react-native';
import { MAX_IDR_AMOUNT } from '../domain/idr';
import { COLORS, FONTS, RADIUS, SPACING, TABULAR_NUMS } from '../ui/theme';

export type KeypadKey =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '000'
  | 'backspace'
  | 'clear';

export interface KeypadKeyEventLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly targetTagName?: string | null;
  readonly targetIsContentEditable?: boolean;
}

const INTERACTIVE_TAGS = new Set(['INPUT', 'TEXTAREA', 'BUTTON', 'A', 'SELECT']);

/** Guards Web physical keyboard shortcuts against browser modifiers and focused controls. */
export function shouldHandleKeypadKeyEvent(event: KeypadKeyEventLike): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return false;
  }
  if (event.targetIsContentEditable) {
    return false;
  }
  const tag = event.targetTagName?.toUpperCase() ?? '';
  if (INTERACTIVE_TAGS.has(tag)) {
    return false;
  }
  return (
    (event.key >= '0' && event.key <= '9') ||
    event.key === 'Backspace' ||
    event.key === 'Escape' ||
    event.key === 'Enter'
  );
}

/** Pure keypad reducer preventing leading zeros and MAX_IDR_AMOUNT overflow. */
export function applyKeypadDigit(currentDigits: string, key: KeypadKey): string {
  const cleaned = currentDigits.replace(/\D/g, '').replace(/^0+/, '');

  if (key === 'clear') {
    return '';
  }
  if (key === 'backspace') {
    return cleaned.slice(0, -1);
  }
  if ((key === '0' || key === '000') && cleaned.length === 0) {
    return '';
  }

  const candidate = `${cleaned}${key}`;
  if (candidate.length > 12) {
    return cleaned;
  }
  const numeric = Number(candidate);
  if (!Number.isSafeInteger(numeric) || numeric > MAX_IDR_AMOUNT) {
    return cleaned;
  }
  return candidate;
}

const KEYPAD_ROWS: readonly (readonly KeypadKey[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['000', '0', 'backspace'],
] as const;

export interface NumericKeypadProps {
  readonly onKeyPress: (key: KeypadKey) => void;
}

function triggerLightHaptic() {
  if (Platform.OS === 'web') return;
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // No-op in headless/test environments without native haptic hardware.
  }
}

export function NumericKeypad({ onKeyPress }: NumericKeypadProps) {
  function handlePress(key: KeypadKey) {
    triggerLightHaptic();
    onKeyPress(key);
  }

  return (
    <View style={styles.grid} accessibilityRole="none">
      {KEYPAD_ROWS.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.row}>
          {row.map((key) => {
            const isBackspace = key === 'backspace';
            const isTripleZero = key === '000';
            return (
              <Pressable
                key={key}
                testID={`keypad-key-${key}`}
                onPress={() => handlePress(key)}
                onLongPress={isBackspace ? () => handlePress('clear') : undefined}
                style={({ pressed }) => [
                  styles.keyBtn,
                  isTripleZero && styles.tripleZeroBtn,
                  pressed && styles.keyBtnPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={
                  isBackspace
                    ? 'Hapus digit'
                    : isTripleZero
                    ? 'Tambah tiga nol'
                    : `Angka ${key}`
                }
              >
                {isBackspace ? (
                  <Delete size={20} strokeWidth={2} color={COLORS.pineDeep} />
                ) : (
                  <Text
                    style={[
                      styles.keyText,
                      TABULAR_NUMS,
                      isTripleZero && styles.tripleZeroText,
                    ]}
                  >
                    {key}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: SPACING.sm,
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  keyBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceWhite,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripleZeroBtn: {
    backgroundColor: COLORS.surfaceMuted,
  },
  keyBtnPressed: {
    backgroundColor: COLORS.matchaSoft,
    borderColor: COLORS.matchaEdge,
  },
  keyText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 20,
    color: COLORS.pineDeep,
  },
  tripleZeroText: {
    fontSize: 16,
    fontFamily: FONTS.headingBold,
  },
});
