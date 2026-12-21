import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, FOREST_PULSE_SCALE, RADIUS } from '../../ui/theme';

const AVATAR_TONES = [
  { bg: FOREST_PULSE_SCALE[950], text: FOREST_PULSE_SCALE[500] },
  { bg: FOREST_PULSE_SCALE[700], text: COLORS.inkOnDark },
  { bg: FOREST_PULSE_SCALE[200], text: FOREST_PULSE_SCALE[950] },
  { bg: FOREST_PULSE_SCALE[800], text: FOREST_PULSE_SCALE[100] },
] as const;

function getParticipantInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

export function ParticipantAvatar({
  name,
  participantIndex,
}: {
  readonly name: string;
  readonly participantIndex: number;
}) {
  const tone = AVATAR_TONES[participantIndex % AVATAR_TONES.length]!;

  return (
    <View style={[styles.avatar, { backgroundColor: tone.bg }]}>
      <Text style={[styles.initials, { color: tone.text }]}>
        {getParticipantInitials(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  initials: {
    fontFamily: FONTS.headingBold,
    fontSize: 11,
  },
});
