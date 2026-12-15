import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  type SwitchProps,
  View,
} from 'react-native';
import { FOREST_PULSE_SCALE, COLORS } from '../ui/theme';

const WEB_ACTIVE_THUMB_PROP = {
  activeThumbColor: COLORS.pineDeep,
} as Partial<SwitchProps>;

const SWITCH_HIT_SLOP = { top: 12, bottom: 12, left: 4, right: 4 } as const;

export interface BotanicalSwitchProps {
  readonly testID?: string;
  readonly accessibilityLabel: string;
  readonly value: boolean;
  readonly onValueChange: (next: boolean) => void;
}

/** Accessible 48x44 switch target keeping compact track visuals on 360dp viewports. */
export function BotanicalSwitch({
  testID,
  accessibilityLabel,
  value,
  onValueChange,
}: BotanicalSwitchProps) {
  const switchNode = (
    <Switch
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      value={value}
      onValueChange={onValueChange}
      hitSlop={SWITCH_HIT_SLOP}
      trackColor={{
        false: COLORS.borderSage,
        true: FOREST_PULSE_SCALE[500],
      }}
      thumbColor={value ? COLORS.pineDeep : COLORS.surfaceWhite}
      {...WEB_ACTIVE_THUMB_PROP}
    />
  );

  if (Platform.OS === 'web') {
    return (
      <Pressable
        testID={testID ? `${testID}-hit-area` : undefined}
        accessible={false}
        onPress={() => onValueChange(!value)}
        style={styles.hitArea}
      >
        <View pointerEvents="none" style={styles.webInner}>
          {switchNode}
        </View>
      </Pressable>
    );
  }

  return (
    <View
      testID={testID ? `${testID}-hit-area` : undefined}
      style={styles.hitArea}
    >
      {switchNode}
    </View>
  );
}

const styles = StyleSheet.create({
  hitArea: {
    minWidth: 48,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  webInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
