import type { LocalDate, LocalHour } from './types';

const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Formats local calendar year/month/day into a branded LocalDate (never UTC). */
export function toLocalDate(date: Date = new Date()): LocalDate {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}` as LocalDate;
}

/** Extracts local clock hour (0..23) for WIB/WITA/WIT hourly aggregations. */
export function toLocalHour(date: Date = new Date()): LocalHour {
  const hour = date.getHours();
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new Error(`Invalid local hour: ${hour}`);
  }
  return hour as LocalHour;
}

/** Parses and validates a YYYY-MM-DD string against real calendar dates. */
export function parseLocalDate(value: string): LocalDate {
  const match = LOCAL_DATE_PATTERN.exec(value);
  if (!match) {
    throw new Error(`Invalid LocalDate format: "${value}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    throw new Error(`Impossible calendar date: "${value}"`);
  }
  return value as LocalDate;
}

export function parseLocalHour(value: number): LocalHour {
  if (!Number.isInteger(value) || value < 0 || value > 23) {
    throw new Error(`Invalid LocalHour: ${value}`);
  }
  return value as LocalHour;
}

/** Shifts a LocalDate by deltaDays using local calendar arithmetic. */
export function addDaysLocalDate(date: LocalDate, deltaDays: number): LocalDate {
  const match = LOCAL_DATE_PATTERN.exec(date);
  if (!match) {
    throw new Error(`Invalid LocalDate: "${date}"`);
  }
  const shifted = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]) + deltaDays
  );
  return toLocalDate(shifted);
}
