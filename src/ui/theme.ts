import { Platform, type ViewStyle } from 'react-native';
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
  xs: 8,
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 9999,
} as const;

export const FONTS = {
  headingSemiBold: 'PlusJakartaSans_600SemiBold',
  headingBold: 'PlusJakartaSans_700Bold',
  bodyRegular: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

export const COLORS = {
  // Primary Botanical Forest & Matcha palette
  pineDeep: '#12271D',
  pineSurface: '#1B3528',
  matchaBright: '#A8DF7A',
  matchaPill: '#B5E68B',
  matchaEdge: '#93CE66',
  matchaSoft: '#E4F4D6',

  // Neutral surfaces & ink
  sageCanvas: '#EDF3E8',
  surfaceWhite: '#FFFFFF',
  surfaceMuted: '#E4ECDE',
  borderSage: '#D7E2CF',
  inkPrimary: '#12271D',
  inkSecondary: '#4E6155',
  inkOnDark: '#FFFFFF',
  inkOnDarkMuted: '#B7C8BE',
  insetDashedOnDark: 'rgba(255, 255, 255, 0.20)',
  overlayScrim: 'rgba(18, 39, 29, 0.35)',

  // Semantic quota states (WCAG AA >= 4.5:1)
  stateNormalBar: '#A8DF7A',
  stateNormalBg: '#E4F4D6',
  stateNormalText: '#164223',
  stateCautionBar: '#E6A82E',
  stateCautionBg: '#FDF1D6',
  stateCautionText: '#6E4600',
  stateCriticalBar: '#E06D3B',
  stateCriticalBg: '#FDE8DF',
  stateCriticalText: '#7A2809',
  stateDepletedBar: '#D64545',
  stateDepletedBg: '#FDE4E4',
  stateDepletedText: '#7F1D1D',

  // Spending pulse 4-step botanical ramp
  pulse0: '#EFF2EE',
  pulse1: '#8AB874',
  pulse2: '#4C7A47',
  pulse3: '#264C34',
  pulse4: '#12271D',

  // Transitional semantic aliases mapped strictly to Botanical tokens
  bgCanvas: '#EDF3E8',
  bgSurface: '#FFFFFF',
  bgSubtle: '#E4ECDE',
  borderHairline: '#D7E2CF',
  textPrimary: '#12271D',
  textSecondary: '#4E6155',
  textMuted: '#4E6155',
  accent: '#12271D',
  accentText: '#FFFFFF',
  accentSurface: '#E4F4D6',
  barTrack: '#E4ECDE',
} as const;

export const PULSE_RAMP = [
  COLORS.pulse0,
  COLORS.pulse1,
  COLORS.pulse2,
  COLORS.pulse3,
  COLORS.pulse4,
] as const;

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
    barColor: COLORS.stateNormalBar,
    badgeBg: COLORS.stateNormalBg,
    badgeText: COLORS.stateNormalText,
  },
  caution: {
    label: 'Waspada',
    barColor: COLORS.stateCautionBar,
    badgeBg: COLORS.stateCautionBg,
    badgeText: COLORS.stateCautionText,
  },
  critical: {
    label: 'Hampir Habis',
    barColor: COLORS.stateCriticalBar,
    badgeBg: COLORS.stateCriticalBg,
    badgeText: COLORS.stateCriticalText,
  },
  depleted: {
    label: 'Overbudget',
    barColor: COLORS.stateDepletedBar,
    badgeBg: COLORS.stateDepletedBg,
    badgeText: COLORS.stateDepletedText,
  },
};

export const ELEVATION: {
  readonly floating: ViewStyle;
  readonly overlay: ViewStyle;
} = {
  floating: Platform.select<ViewStyle>({
    web: {
      boxShadow: '0 6px 20px rgba(18, 39, 29, 0.10)',
    } as ViewStyle,
    default: {
      shadowColor: COLORS.pineDeep,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.1,
      shadowRadius: 16,
      elevation: 4,
    },
  }),
  overlay: Platform.select<ViewStyle>({
    web: {
      boxShadow: '0 12px 32px rgba(18, 39, 29, 0.16)',
    } as ViewStyle,
    default: {
      shadowColor: COLORS.pineDeep,
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.16,
      shadowRadius: 24,
      elevation: 8,
    },
  }),
};

export const TABULAR_NUMS = {
  fontVariant: ['tabular-nums'] as ['tabular-nums'],
};
