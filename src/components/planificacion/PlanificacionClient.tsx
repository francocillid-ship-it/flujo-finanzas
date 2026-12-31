"use client";

import { useMemo, useState, useTransition } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Plus, Trash2 } from "lucide-react";
import { createScheduledItemAction, deleteScheduledItemAction } from "@/actions/finance";
import {
  computeCashForecast,
  type ForecastHorizon,
  type MonthlyLaborStatInput,
} from "@/lib/forecast/engine";
import { formatDateAr, formatShortDateAr, todayAr } from "@/lib/dates";
import { FREQUENCY_LABELS, SCHEDULED_TYPE_LABELS } from "@/lib/labels";
import { formatMoney, formatMoneyCompact } from "@/lib/money";
import type { ScheduledItemRow } from "@/lib/types";
import { MoneyText, StatusBadge } from "@/components/ui/primitives";

export function PlanificacionClient({
  startingLiquidBalance,
  historicalMonthlyLabor,
  pendingWorkshopLabor,
  scheduledItems,
}: {
  startingLiquidBalance: string;
  historicalMonthlyLabor: MonthlyLaborStatInput[];
  pendingWorkshopLabor: string;
  scheduledItems: ScheduledItemRow[];
}) {
  const [horizon, setHorizon] = useState<ForecastHorizon>(60);
  const [includeOptional, setIncludeOptional] = useState(false);
  const [savingsPct, setSavingsPct] = useState(15);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const forecast = useMemo(
    () =>
      computeCashForecast({
        startDate: todayAr(),
        horizonDays: horizon,
        startingLiquidBalance,
        currency: "ARS",
        historicalMonthlyLabor,
        pendingWorkshopLabor,
        includePlannedPurchases: includeOptional,
        savingsAllocationPct: savingsPct,
        scheduledItems: scheduledItems
          .filter((s) => s.is_active && s.status === "active")
          .map((s) => ({
            id: s.id,
            name: s.name,
            amount: s.amount,
            currency: s.currency,
            itemType: s.item_type,
            frequency: s.frequency,
            nextDueDate: s.next_due_date,
            endDate: s.end_date,
            isMandatory: s.is_mandatory,
          })),
      }),
    [horizon, startingLiquidBalance, historicalMonthlyLabor, pendingWorkshopLabor, includeOptional, savingsPct, scheduledItems]
  );

  const chartData = forecast.series.map((p) => ({
    label: formatShortDateAr(p.date),
    Conservador: p.conservative,
    Normal: p.normal,
    Optimista: p.optimistic,
  }));

  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback({ ok: res.ok, text: res.ok ? res.message ?? "Guardado." : res.error ?? "Error." });
    });
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="surface rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1.5">
          {([30, 60, 90] as ForecastHorizon[]).map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHorizon(h)}
              className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                horizon === h
                  ? "bg-[var(--ink-primary)] text-white"
                  : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
              }`}
            >
              {h} días
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--ink-secondary)]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={includeOptional}
              onChange={(e) => setIncludeOptional(e.target.checked)}
            />
            Incluir compras futuras opcionales
          </label>
          <label className="flex items-center gap-2">
            Reserva ahorro:
            <input
              type="number"
              min={0}
              max={80}
              value={savingsPct}
              onChange={(e) => setSavingsPct(Number(e.target.value) || 0)}
              className="input-field w-16 py-1 px-2 text-xs tabular-nums"
            />
            %
          </label>
        </div>
      </div>

      {/* 3 Scenarios */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {(
          [
            { key: "conservative", label: "Conservador (P25)", tone: "border-amber-300" },
            { key: "normal", label: "Normal (Mediana)", tone: "border-[var(--ink-primary)]" },
            { key: "optimistic", label: "Optimista (P75)", tone: "border-emerald-300" },
          ] as const
        ).map(({ key, label, tone }) => {
          const s = forecast.scenarios[key];
          return (
            <div key={key} className={`surface rounded-md p-4 border-t-2 ${tone} space-y-2`}>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  {label}
                </p>
                {s.hasNegativeRisk && <StatusBadge tone="negative">Riesgo negativo</StatusBadge>}
              </div>
              <p className="text-xl font-semibold">
                <MoneyText value={s.projectedEndBalance} decimals={0} />
              </p>
              <div className="text-xs text-[var(--ink-secondary)] space-y-1 pt-1 border-t border-[var(--border-hairline)]">
                <div className="flex justify-between">
                  <span>Mano de obra mensual est.</span>
                  <MoneyText value={s.expectedMonthlyLabor} decimals={0} />
                </div>
                <div className="flex justify-between">
                  <span>Ingresos proyectados ({horizon}d)</span>
                  <MoneyText value={s.expectedTotalIncome} decimals={0} />
                </div>
                <div className="flex justify-between">
                  <span>Compromisos obligatorios</span>
                  <MoneyText value={s.mandatoryExpenses} decimals={0} />
                </div>
                <div className="flex justify-between">
                  <span>Reserva ahorro sugerida</span>
                  <MoneyText value={s.suggestedSavingsReserve} decimals={0} />
                </div>
                <div className="flex justify-between">
                  <span>Piso mínimo del período</span>
                  <MoneyText value={s.lowestBalance} decimals={0} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Forecast Chart */}
      <div className="surface rounded-md p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Proyección de saldo líquido ({horizon} días)</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Saldo actual real: <MoneyText value={forecast.startingLiquidBalance} decimals={0} /> · Variabilidad histórica: {forecast.stats.variabilityPct}% ({forecast.stats.monthsCount} meses)
            </p>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Los valores son proyecciones — nunca se suman al disponible real.
          </p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="2 2" stroke="#e4e4df" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#84847e" }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => formatMoneyCompact(v, "ARS")} tick={{ fontSize: 11, fill: "#84847e" }} axisLine={false} tickLine={false} />
              <ReferenceLine y={0} stroke="#b91c1c" strokeDasharray="3 3" />
              <Tooltip
                formatter={(value: number, name: string) => [formatMoney(value, "ARS", { decimals: 0 }), name]}
                contentStyle={{ backgroundColor: "#ffffff", border: "1px solid #e4e4df", borderRadius: "6px", fontSize: "12px" }}
              />
              <Line type="monotone" dataKey="Conservador" stroke="#a16207" strokeWidth={1.75} strokeDasharray="4 4" dot={false} />
              <Line type="monotone" dataKey="Normal" stroke="#141413" strokeWidth={2.2} strokeDasharray="5 3" dot={false} />
              <Line type="monotone" dataKey="Optimista" stroke="#15803d" strokeWidth={1.75} strokeDasharray="4 4" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Create Scheduled Item */}
      <div className="surface rounded-md p-5 space-y-3">
        <h2 className="text-sm font-semibold">Agregar gasto recurrente, vencimiento o compra futura</h2>
        <form
          action={(fd) => run(() => createScheduledItemAction(fd))}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <input name="name" required placeholder="Ej: Alquiler casa / Monotributo" className="input-field" />
          <input name="amount" required placeholder="Monto estimado" className="input-field tabular-nums" />
          <select name="item_type" className="input-field" defaultValue="recurring_expense">
            {Object.entries(SCHEDULED_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select name="frequency" className="input-field" defaultValue="monthly">
            {Object.entries(FREQUENCY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input name="next_due_date" type="date" defaultValue={todayAr()} required className="input-field" />
          <select name="currency" className="input-field" defaultValue="ARS">
            <option value="ARS">ARS</option>
            <option value="USD">USD</option>
          </select>
          <div className="sm:col-span-2 flex items-end justify-end">
            <button type="submit" disabled={isPending} className="btn-primary w-full sm:w-auto">
              <Plus className="w-4 h-4" />
              Guardar compromiso
            </button>
          </div>
        </form>
        {feedback && (
          <p className={`text-xs px-3 py-2 rounded border ${feedback.ok ? "bg-[var(--accent-positive-bg)] text-[var(--accent-positive)] border-emerald-200" : "bg-[var(--accent-negative-bg)] text-[var(--accent-negative)] border-red-200"}`}>
            {feedback.text}
          </p>
        )}
      </div>

      {/* Scheduled List */}
      <div className="surface rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-hairline)]">
          <h2 className="text-sm font-semibold">Compromisos y compras planificadas ({scheduledItems.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 text-left text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2.5 px-4 font-medium">Concepto</th>
                <th className="py-2.5 px-4 font-medium">Tipo</th>
                <th className="py-2.5 px-4 font-medium">Frecuencia</th>
                <th className="py-2.5 px-4 font-medium">Próximo vencimiento</th>
                <th className="py-2.5 px-4 font-medium text-right">Monto</th>
                <th className="py-2.5 px-4 font-medium text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {scheduledItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[var(--ink-muted)]">
                    No tenés gastos recurrentes ni compras planificadas aún.
                  </td>
                </tr>
              ) : (
                scheduledItems.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 px-4 font-medium">{item.name}</td>
                    <td className="py-2.5 px-4">
                      <StatusBadge tone={item.is_mandatory ? "warning" : "neutral"}>
                        {SCHEDULED_TYPE_LABELS[item.item_type]}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[var(--ink-secondary)]">
                      {FREQUENCY_LABELS[item.frequency]}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[var(--ink-secondary)]">
                      {formatDateAr(item.next_due_date)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-medium">
                      <MoneyText value={item.amount} currency={item.currency} decimals={0} />
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => run(() => deleteScheduledItemAction(item.id))}
                        className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent-negative)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
