import type { FontScaleMode } from '../domain/types';

export const MIN_TOUCH_TARGET = 44;
export const MAX_EFFECTIVE_FONT_SCALE = 1.5;

const APP_FONT_SCALE_FACTORS: Record<FontScaleMode, number> = {
  normal: 1.0,
  large: 1.2,
  xlarge: 1.35,
};

/** Caps stacked OS + in-app font scaling so 360dp layouts never clip. */
export function computeEffectiveFontScale(
  osFontScale: number,
  appMode: FontScaleMode
): number {
  const safeOs = Number.isFinite(osFontScale) && osFontScale > 0 ? osFontScale : 1.0;
  const appFactor = APP_FONT_SCALE_FACTORS[appMode];
  const combined = safeOs * appFactor;
  return Number(Math.min(combined, MAX_EFFECTIVE_FONT_SCALE).toFixed(3));
}

export function scaledFont(basePx: number, effectiveScale: number): number {
  return Math.round(basePx * effectiveScale);
}
