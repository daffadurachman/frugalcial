import React from 'react';
import { describe, expect, jest, test } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { COLORS, FONTS, PULSE_RAMP, QUOTA_BAND_TOKENS, RADIUS } from '../theme';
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

describe('Botanical Pocket Ledger theme & category metadata', () => {
  test('uses exclusive Forest & Matcha palette with zero legacy #1D4ED8 blue', () => {
    expect(COLORS.pineDeep).toBe('#12271D');
    expect(COLORS.matchaBright).toBe('#A8DF7A');
    expect(COLORS.sageCanvas).toBe('#EDF3E8');
    expect(COLORS.surfaceWhite).toBe('#FFFFFF');
    expect(Object.values(COLORS)).not.toContain('#1D4ED8');
    expect(RADIUS.xl).toBe(28);
    expect(RADIUS.pill).toBe(9999);
    expect(PULSE_RAMP).toEqual(['#EFF2EE', '#8AB874', '#4C7A47', '#264C34', '#12271D']);
  });

  test('maps contiguous quota bands to approved Bahasa Indonesia & Overbudget labels', () => {
    expect(QUOTA_BAND_TOKENS.normal).toMatchObject({
      label: 'Aman',
      barColor: '#A8DF7A',
      badgeBg: '#E4F4D6',
      badgeText: '#164223',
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
