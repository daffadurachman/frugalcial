import type { IdrAmount, QuotaBand } from '../domain/types';

export interface QuotaMetrics {
  readonly baseAllocation: IdrAmount;
  readonly carryoverAmount: number;
  readonly effectiveAllocation: number;
  readonly spent: number;
  readonly remaining: number;
  readonly rawRemainingPercent: number;
  readonly displayPercent: number;
  readonly usedPercent: number;
  readonly overspentAmount: number;
  readonly band: QuotaBand;
}

/** Computes contiguous quota bands and percentages without stored spend drift. */
export function computeQuotaMetrics(
  baseAllocation: IdrAmount,
  carryoverAmount: number,
  spent: number
): QuotaMetrics {
  const safeCarryover = Math.max(0, Math.trunc(carryoverAmount));
  const safeSpent = Math.max(0, Math.trunc(spent));
  const effectiveAllocation = baseAllocation + safeCarryover;
  const remaining = Math.max(0, effectiveAllocation - safeSpent);
  const overspentAmount = Math.max(0, safeSpent - effectiveAllocation);

  const rawRemainingPercent =
    effectiveAllocation > 0
      ? Math.max(0, ((effectiveAllocation - safeSpent) / effectiveAllocation) * 100)
      : 0;

  let displayPercent: number;
  if (remaining <= 0) {
    displayPercent = 0;
  } else {
    const rounded = Math.round(rawRemainingPercent);
    displayPercent = Math.min(100, Math.max(1, rounded));
  }

  const usedPercent =
    effectiveAllocation > 0
      ? Math.round((safeSpent / effectiveAllocation) * 100)
      : 0;

  let band: QuotaBand;
  if (remaining <= 0) {
    band = 'depleted';
  } else if (rawRemainingPercent <= 20) {
    band = 'critical';
  } else if (rawRemainingPercent <= 50) {
    band = 'caution';
  } else {
    band = 'normal';
  }

  return {
    baseAllocation,
    carryoverAmount: safeCarryover,
    effectiveAllocation,
    spent: safeSpent,
    remaining,
    rawRemainingPercent,
    displayPercent,
    usedPercent,
    overspentAmount,
    band,
  };
}
