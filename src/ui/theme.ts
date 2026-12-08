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

/** Monochromatic Forest Pulse green tonal scale (50-950) anchored on #7CD644. */
export const FOREST_PULSE_SCALE = {
  50: '#F3FAEE',
  100: '#E3F5D6',
  200: '#C5EAAB',
  300: '#A0DF74',
  400: '#8DDA5A',
  500: '#7CD644',
  600: '#58AE29',
  700: '#397E18',
  800: '#214F0E',
  900: '#133009',
  950: '#0B1D06',
} as const;

export const COLORS = {
  // Forest Pulse core roles & 50-950 scale aliases
  primary: FOREST_PULSE_SCALE[500],
  secondary: '#3FA35C',
  accent: '#AEB552',
  neutral: '#777F74',

  pineDeep: FOREST_PULSE_SCALE[950],
  pineSurface: FOREST_PULSE_SCALE[900],
  matchaBright: FOREST_PULSE_SCALE[500],
  matchaPill: FOREST_PULSE_SCALE[300],
  matchaEdge: FOREST_PULSE_SCALE[200],
  matchaSoft: FOREST_PULSE_SCALE[100],

  // Neutral surfaces & WCAG AA ink
  sageCanvas: FOREST_PULSE_SCALE[50],
  surfaceWhite: '#FFFFFF',
  surfaceMuted: '#E7F0E2',
  borderSage: '#D6E4CF',
  inkPrimary: FOREST_PULSE_SCALE[950],
  inkSecondary: '#4F5A4B',
  inkOnDark: '#FFFFFF',
  inkOnDarkMuted: '#B8CBB2',
  insetDashedOnDark: 'rgba(255, 255, 255, 0.20)',
  overlayScrim: 'rgba(11, 29, 6, 0.35)',

  // Semantic quota states (WCAG AA >= 4.5:1)
  stateNormalBar: FOREST_PULSE_SCALE[500],
  stateNormalBg: FOREST_PULSE_SCALE[100],
  stateNormalText: FOREST_PULSE_SCALE[800],
  stateCautionBar: '#E6A82E',
  stateCautionBg: '#FDF1D6',
  stateCautionText: '#6E4600',
  stateCriticalBar: '#E06D3B',
  stateCriticalBg: '#FDE8DF',
  stateCriticalText: '#7A2809',
  stateDepletedBar: '#D64545',
  stateDepletedBg: '#FDE4E4',
  stateDepletedText: '#7F1D1D',

  // Spending pulse 4-step Forest Pulse ramp
  pulse0: '#EEF3EB',
  pulse1: FOREST_PULSE_SCALE[500],
  pulse2: '#3FA35C',
  pulse3: FOREST_PULSE_SCALE[800],
  pulse4: FOREST_PULSE_SCALE[950],

  // Transitional semantic aliases mapped strictly to Forest Pulse tokens
  bgCanvas: FOREST_PULSE_SCALE[50],
  bgSurface: '#FFFFFF',
  bgSubtle: '#E7F0E2',
  borderHairline: '#D6E4CF',
  textPrimary: FOREST_PULSE_SCALE[950],
  textSecondary: '#4F5A4B',
  textMuted: '#4F5A4B',
  accentText: '#FFFFFF',
  accentSurface: FOREST_PULSE_SCALE[100],
  barTrack: '#E7F0E2',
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
      boxShadow: '0 6px 20px rgba(11, 29, 6, 0.10)',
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
      boxShadow: '0 12px 32px rgba(11, 29, 6, 0.16)',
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
