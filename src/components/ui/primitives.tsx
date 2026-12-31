import { formatMoney, type Decimal } from "@/lib/money";
import type { Currency } from "@/lib/types";
import { cn } from "@/lib/utils";

export function MoneyText({
  value,
  currency = "ARS",
  decimals = 2,
  showSign = false,
  className,
}: {
  value: Decimal.Value | null | undefined;
  currency?: Currency;
  decimals?: 0 | 2;
  showSign?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("tabular-nums whitespace-nowrap", className)}>
      {formatMoney(value, currency, { decimals, showSign })}
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 mb-6 border-b border-[var(--border-hairline)]">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-[var(--ink-secondary)] mt-1">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

export function StatTile({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  tone?: "default" | "positive" | "negative" | "warning" | "info";
}) {
  const toneClass = {
    default: "text-[var(--ink-primary)]",
    positive: "text-[var(--accent-positive)]",
    negative: "text-[var(--accent-negative)]",
    warning: "text-[var(--accent-warning)]",
    info: "text-[var(--accent-info)]",
  }[tone];

  return (
    <div className="surface rounded-md p-4">
      <p className="text-xs font-medium text-[var(--ink-muted)] uppercase tracking-wider">
        {label}
      </p>
      <div className={cn("text-xl font-semibold tracking-tight mt-1.5", toneClass)}>
        {value}
      </div>
      {sub && <p className="text-xs text-[var(--ink-secondary)] mt-1">{sub}</p>}
    </div>
  );
}

export function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "positive" | "negative" | "warning" | "info";
}) {
  const styles = {
    neutral: "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)]",
    positive: "bg-[var(--accent-positive-bg)] text-[var(--accent-positive)] border-emerald-200",
    negative: "bg-[var(--accent-negative-bg)] text-[var(--accent-negative)] border-red-200",
    warning: "bg-[var(--accent-warning-bg)] text-[var(--accent-warning)] border-amber-200",
    info: "bg-[var(--accent-info-bg)] text-[var(--accent-info)] border-blue-200",
  }[tone];

  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border whitespace-nowrap",
        styles
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="surface rounded-md p-8 text-center">
      <p className="text-sm font-medium text-[var(--ink-primary)]">{title}</p>
      <p className="text-sm text-[var(--ink-secondary)] mt-1 max-w-md mx-auto">
        {description}
      </p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
