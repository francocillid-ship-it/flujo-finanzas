import Decimal from "decimal.js";

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type Currency = "ARS" | "USD";

export function D(value: Decimal.Value | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") {
    return new Decimal(0);
  }
  if (Decimal.isDecimal(value)) {
    return value;
  }
  const normalized = typeof value === "string" ? value.trim() : value;
  if (normalized === "") return new Decimal(0);
  return new Decimal(normalized);
}

export function round2(value: Decimal.Value | null | undefined): Decimal {
  return D(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function toFixed2(value: Decimal.Value | null | undefined): string {
  return round2(value).toFixed(2);
}

export function toNumber2(value: Decimal.Value | null | undefined): number {
  return Number(toFixed2(value));
}

export function sumD(values: Array<Decimal.Value | null | undefined>): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(D(v)), new Decimal(0));
}

/**
 * Formats monetary amounts using Argentine conventions:
 * ARS: "$ 1.234.567,89"
 * USD: "US$ 1.234,56"
 */
export function formatMoney(
  value: Decimal.Value | null | undefined,
  currency: Currency = "ARS",
  options?: { decimals?: 0 | 2; showSign?: boolean }
): string {
  const decimals = options?.decimals ?? 2;
  const d = round2(value);
  const absNum = Number(d.abs().toFixed(decimals));

  const formatted = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(absNum);

  const prefix = currency === "USD" ? "US$" : "$";
  const sign = d.isNegative() ? "-" : options?.showSign && d.gt(0) ? "+" : "";
  return `${sign}${prefix}\u00A0${formatted}`;
}

export function formatMoneyCompact(
  value: Decimal.Value | null | undefined,
  currency: Currency = "ARS"
): string {
  const d = D(value);
  const abs = d.abs();
  const prefix = currency === "USD" ? "US$" : "$";
  const sign = d.isNegative() ? "-" : "";

  if (abs.gte(1_000_000)) {
    const num = Number(abs.div(1_000_000).toFixed(1));
    return `${sign}${prefix}\u00A0${num.toLocaleString("es-AR")}M`;
  }
  if (abs.gte(1_000)) {
    const num = Number(abs.div(1_000).toFixed(0));
    return `${sign}${prefix}\u00A0${num.toLocaleString("es-AR")}k`;
  }
  return formatMoney(d, currency, { decimals: 0 });
}

/**
 * Parses Argentine or standard decimal input safely into a Decimal string (e.g. "1234.56").
 * Accepts "1.234.567,89", "1234,56", "1234.56", "$ 1.500", etc.
 */
export function parseMoneyInput(raw: string): Decimal | null {
  const cleaned = raw.replace(/[^0-9.,-]/g, "").trim();
  if (!cleaned || cleaned === "-") return null;

  let normalized = cleaned;
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    // Whichever appears last is the decimal separator.
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    normalized = cleaned.replace(",", ".");
  } else if (hasDot) {
    // If single dot with exactly 3 trailing digits and no decimals expected, treat as thousands separator.
    const parts = cleaned.split(".");
    if (parts.length > 2 || (parts.length === 2 && (parts[1]?.length ?? 0) === 3 && (parts[0]?.replace("-", "").length ?? 0) >= 1)) {
      normalized = cleaned.replace(/\./g, "");
    }
  }

  try {
    const dec = new Decimal(normalized);
    if (!dec.isFinite()) return null;
    return round2(dec);
  } catch {
    return null;
  }
}

/**
 * Splits a total amount into N decimal-safe installments; any rounding remainder goes to the last one.
 */
export function splitInstallments(total: Decimal.Value, count: number): Decimal[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("La cantidad de cuotas debe ser un entero positivo.");
  }
  const t = round2(total);
  const base = t.div(count).toDecimalPlaces(2, Decimal.ROUND_DOWN);
  const remainder = t.minus(base.mul(count));
  const result: Decimal[] = [];
  for (let i = 0; i < count; i++) {
    result.push(i === count - 1 ? base.plus(remainder) : base);
  }
  return result;
}

export function percentOf(base: Decimal.Value, pct: Decimal.Value): Decimal {
  return round2(D(base).mul(D(pct)).div(100));
}

export { Decimal };
