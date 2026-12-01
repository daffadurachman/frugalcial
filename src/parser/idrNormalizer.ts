import { parseIdrAmount } from '../domain/idr';
import type { IdrAmount } from '../domain/types';

/**
 * Normalizes Indonesian bank/e-wallet currency strings (e.g. "Rp35.000,00",
 * "IDR 35,000.00", "Rp 1.250.000") into whole positive IdrAmount integers.
 */
export function normalizeIdrAmount(raw: string): IdrAmount | null {
  const cleaned = raw
    .trim()
    .replace(/^(?:Rp|IDR)\.?\s*/i, '')
    .replace(/\s+/g, '')
    .replace(/[.,]+$/, '');

  if (!/^\d[\d.,]*$/.test(cleaned)) {
    return null;
  }

  // Strip trailing 2-digit decimal cents (e.g. ",00" or ".00") before thousand separators.
  const withoutTrailingCents = cleaned.replace(/(?:[.,]\d{2})$/, '');
  const digitsOnly = withoutTrailingCents.replace(/[.,]/g, '');
  if (!/^\d+$/.test(digitsOnly)) {
    return null;
  }

  const parsed = Number(digitsOnly);
  try {
    return parseIdrAmount(parsed);
  } catch {
    return null;
  }
}
