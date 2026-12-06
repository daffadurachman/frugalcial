import type { IdrAmount, SignedIdrDelta } from './types';

export const MAX_IDR_AMOUNT = 999_999_999_999;

/** Validates a positive whole-IDR integer within PRD upper bounds. */
export function parseIdrAmount(value: number): IdrAmount {
  if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_IDR_AMOUNT) {
    throw new Error(
      `IDR amount must be a whole integer between 1 and ${MAX_IDR_AMOUNT}, received ${value}`
    );
  }
  return value as IdrAmount;
}

/** Validates a non-zero signed whole-IDR delta for Safe Savings adjustments. */
export function parseSignedIdrDelta(value: number): SignedIdrDelta {
  if (
    !Number.isSafeInteger(value) ||
    value === 0 ||
    Math.abs(value) > MAX_IDR_AMOUNT
  ) {
    throw new Error(
      `IDR delta must be a non-zero integer within +/-${MAX_IDR_AMOUNT}, received ${value}`
    );
  }
  return value as SignedIdrDelta;
}

/** Deterministic id-ID dot-grouped IDR formatter (safe across Hermes/Node/Web). */
export function formatIdr(amount: number): string {
  const truncated = Math.trunc(Number.isFinite(amount) ? amount : 0);
  const sign = truncated < 0 ? '-' : '';
  const digits = String(Math.abs(truncated)).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    '.'
  );
  return `${sign}Rp${digits}`;
}
