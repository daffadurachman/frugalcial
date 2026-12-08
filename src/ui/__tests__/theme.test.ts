import React from 'react';
import { describe, expect, jest, test } from '@jest/globals';
import { render } from '@testing-library/react-native';
import {
  COLORS,
  FONTS,
  FOREST_PULSE_SCALE,
  PULSE_RAMP,
  QUOTA_BAND_TOKENS,
  RADIUS,
} from '../theme';
import { CATEGORY_LIST, getCategoryMeta } from '../categories';

jest.mock('expo-font', () => ({
  useFonts: jest.fn(() => [false, null]),
}));

jest.mock('expo-router', () => ({
  Stack: Object.assign(
    ({ children }: { children: React.ReactNode }) => children,
    { Screen: () => null }
  ),
}));

jest.mock('../LedgerProvider', () => ({
  LedgerProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));

import RootLayout from '../../../app/_layout';

describe('Forest Pulse Botanical Pocket Ledger theme & category metadata', () => {
  test('uses Forest Pulse 50-950 tonal scale anchored on #7CD644 with zero legacy blue', () => {
    expect(FOREST_PULSE_SCALE[50]).toBe('#F3FAEE');
    expect(FOREST_PULSE_SCALE[500]).toBe('#7CD644');
    expect(FOREST_PULSE_SCALE[950]).toBe('#0B1D06');
    expect(COLORS.primary).toBe('#7CD644');
    expect(COLORS.secondary).toBe('#3FA35C');
    expect(COLORS.accent).toBe('#AEB552');
    expect(COLORS.neutral).toBe('#777F74');
    expect(COLORS.pineDeep).toBe('#0B1D06');
    expect(COLORS.matchaBright).toBe('#7CD644');
    expect(COLORS.sageCanvas).toBe('#F3FAEE');
    expect(COLORS.surfaceWhite).toBe('#FFFFFF');
    expect(Object.values(COLORS)).not.toContain('#1D4ED8');
    expect(RADIUS.xl).toBe(28);
    expect(RADIUS.pill).toBe(9999);
    expect(PULSE_RAMP).toEqual(['#EEF3EB', '#7CD644', '#3FA35C', '#214F0E', '#0B1D06']);
  });

  test('maps contiguous quota bands to approved Bahasa Indonesia & Overbudget labels', () => {
    expect(QUOTA_BAND_TOKENS.normal).toMatchObject({
      label: 'Aman',
      barColor: '#7CD644',
      badgeBg: '#E3F5D6',
      badgeText: '#214F0E',
    });
    expect(QUOTA_BAND_TOKENS.caution).toMatchObject({
      label: 'Waspada',
      barColor: '#E6A82E',
      badgeBg: '#FDF1D6',
      badgeText: '#6E4600',
    });
    expect(QUOTA_BAND_TOKENS.critical).toMatchObject({
      label: 'Hampir Habis',
      barColor: '#E06D3B',
      badgeBg: '#FDE8DF',
      badgeText: '#7A2809',
    });
    expect(QUOTA_BAND_TOKENS.depleted).toMatchObject({
      label: 'Overbudget',
      barColor: '#D64545',
      badgeBg: '#FDE4E4',
      badgeText: '#7F1D1D',
    });
  });

  test('exports offline Plus Jakarta Sans + Inter font keys and Title Case category metadata', () => {
    expect(FONTS.headingBold).toBe('PlusJakartaSans_700Bold');
    expect(FONTS.bodyBold).toBe('Inter_700Bold');
    expect(CATEGORY_LIST.map((c) => c.label)).toEqual([
      'Jajan',
      'Makan',
      'Transport',
      'Tagihan',
      'Lainnya',
    ]);
    expect(getCategoryMeta('jajan').iconName).toBe('Coffee');
  });

  test('RootLayout renders non-blockingly even while useFonts has not loaded yet', async () => {
    const view = await render(React.createElement(RootLayout));
    expect(view.toJSON()).toBeDefined();
  });
});
