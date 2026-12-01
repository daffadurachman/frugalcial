import type { QuotaBand } from '../domain/types';

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
} as const;

export const COLORS = {
  bgCanvas: '#F7F7F5',
  bgSurface: '#FFFFFF',
  bgSubtle: '#EFEFEA',
  borderHairline: '#E2E2DC',
  textPrimary: '#17191C',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  accent: '#1D4ED8',
  accentText: '#FFFFFF',
  accentSurface: '#EFF6FF',
  barTrack: '#E6E6E0',
} as const;

export const QUOTA_BAND_TOKENS: Record<
  QuotaBand,
  {
    readonly label: string;
    readonly barColor: string;
    readonly badgeBg: string;
    readonly badgeText: string;
  }
> = {
  normal: {
    label: 'Aman',
    barColor: '#15803D',
    badgeBg: '#DCFCE7',
    badgeText: '#14532D',
  },
  caution: {
    label: 'Hati-hati',
    barColor: '#B45309',
    badgeBg: '#FEF3C7',
    badgeText: '#78350F',
  },
  critical: {
    label: 'Kritis',
    barColor: '#B91C1C',
    badgeBg: '#FEE2E2',
    badgeText: '#7F1D1D',
  },
  depleted: {
    label: 'Over budget',
    barColor: '#991B1B',
    badgeBg: '#FEE2E2',
    badgeText: '#7F1D1D',
  },
};

export const TABULAR_NUMS = {
  fontVariant: ['tabular-nums'] as ['tabular-nums'],
};
