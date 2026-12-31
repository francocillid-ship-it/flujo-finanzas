import { formatInTimeZone, toZonedTime } from "date-fns-tz";
import { es } from "date-fns/locale";
import { addDays, addMonths, format, parseISO } from "date-fns";

export const AR_TIMEZONE = "America/Argentina/Buenos_Aires";

/**
 * Returns today's date string (YYYY-MM-DD) in America/Argentina/Buenos_Aires.
 */
export function todayAr(now: Date = new Date()): string {
  return formatInTimeZone(now, AR_TIMEZONE, "yyyy-MM-dd");
}

/**
 * Converts an ISO timestamp string to YYYY-MM-DD in America/Argentina/Buenos_Aires.
 */
export function toDateAr(isoTimestamp: string | Date): string {
  const date = typeof isoTimestamp === "string" ? new Date(isoTimestamp) : isoTimestamp;
  return formatInTimeZone(date, AR_TIMEZONE, "yyyy-MM-dd");
}

/**
 * Returns YYYY-MM month key in America/Argentina/Buenos_Aires.
 */
export function monthKeyAr(dateOrIso: string | Date): string {
  if (typeof dateOrIso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateOrIso)) {
    return dateOrIso.slice(0, 7);
  }
  const date = typeof dateOrIso === "string" ? new Date(dateOrIso) : dateOrIso;
  return formatInTimeZone(date, AR_TIMEZONE, "yyyy-MM");
}

/**
 * Formats YYYY-MM-DD or timestamp into "31 dic 2026".
 */
export function formatDateAr(value: string | Date | null | undefined): string {
  if (!value) return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return format(parseISO(value), "d MMM yyyy", { locale: es });
  }
  const date = typeof value === "string" ? new Date(value) : value;
  return formatInTimeZone(date, AR_TIMEZONE, "d MMM yyyy", { locale: es });
}

export function formatShortDateAr(value: string | Date | null | undefined): string {
  if (!value) return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return format(parseISO(value), "dd/MM", { locale: es });
  }
  const date = typeof value === "string" ? new Date(value) : value;
  return formatInTimeZone(date, AR_TIMEZONE, "dd/MM", { locale: es });
}

export function formatMonthLabelAr(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(Date.UTC(y, m - 1, 15));
  const raw = format(d, "MMM yyyy", { locale: es }).replace(".", "");
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function addDaysIso(isoDate: string, days: number): string {
  return format(addDays(parseISO(isoDate), days), "yyyy-MM-dd");
}

export function addMonthsIso(isoDate: string, months: number): string {
  return format(addMonths(parseISO(isoDate), months), "yyyy-MM-dd");
}

export function nowArDate(): Date {
  return toZonedTime(new Date(), AR_TIMEZONE);
}

export function startOfMonthAr(now: Date = new Date()): string {
  return `${todayAr(now).slice(0, 7)}-01`;
}

export function currentMonthKeyAr(now: Date = new Date()): string {
  return todayAr(now).slice(0, 7);
}
