"use client";

import { useState, useTransition } from "react";
import { addExchangeRateAction, updateSettingsAction } from "@/actions/finance";
import { formatDateAr, todayAr } from "@/lib/dates";
import { MoneyText } from "@/components/ui/primitives";

interface RateRow {
  id: string;
  rate: string;
  rate_type: string;
  effective_date: string;
  notes: string | null;
}

export function AjustesClient({
  displayName,
  defaultStrategy,
  rates,
}: {
  displayName: string;
  defaultStrategy: "parts_first" | "pro_rata";
  rates: RateRow[];
}) {
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback({ ok: res.ok, text: res.ok ? res.message ?? "Guardado." : res.error ?? "Error." });
    });
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <p className={`text-xs px-3 py-2 rounded border ${feedback.ok ? "bg-[var(--accent-positive-bg)] text-[var(--accent-positive)] border-emerald-200" : "bg-[var(--accent-negative-bg)] text-[var(--accent-negative)] border-red-200"}`}>
          {feedback.text}
        </p>
      )}

      {/* General & Attribution Settings */}
      <form
        action={(fd) => run(() => updateSettingsAction(fd))}
        className="surface rounded-md p-5 space-y-4 max-w-2xl"
      >
        <h2 className="text-sm font-semibold">Preferencias generales</h2>
        <div>
          <label className="block text-xs text-[var(--ink-secondary)] mb-1">Tu nombre</label>
          <input name="display_name" defaultValue={displayName} className="input-field" />
        </div>
        <div>
          <label className="block text-xs text-[var(--ink-secondary)] mb-1">
            Criterio por defecto para pagos parciales del taller (<code>paymentType = &apos;items&apos;</code>)
          </label>
          <select
            name="default_attribution_strategy"
            defaultValue={defaultStrategy}
            className="input-field"
          >
            <option value="parts_first">
              Repuestos primero (conservador — recomendado)
            </option>
            <option value="pro_rata">
              Proporcional entre mano de obra y repuestos
            </option>
          </select>
          <p className="text-[11px] text-[var(--ink-muted)] mt-1">
            Con &ldquo;Repuestos primero&rdquo;, si un cliente paga exactamente el costo de los repuestos, no se contabiliza como ganancia personal hasta que pague la mano de obra.
          </p>
        </div>
        <div className="text-xs text-[var(--ink-muted)] pt-1">
          Zona horaria fija: <code>America/Argentina/Buenos_Aires</code> · Moneda principal: <code>ARS</code> · Secundaria: <code>USD</code>
        </div>
        <button type="submit" disabled={isPending} className="btn-primary">
          Guardar preferencias
        </button>
      </form>

      {/* Exchange Rates (USD -> ARS) */}
      <div className="surface rounded-md p-5 space-y-4 max-w-2xl">
        <div>
          <h2 className="text-sm font-semibold">Tipo de cambio de referencia (USD → ARS)</h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Se usa únicamente para mostrar el equivalente consolidado en reportes, sin alterar tus saldos reales en cada moneda.
          </p>
        </div>

        <form
          action={(fd) => run(() => addExchangeRateAction(fd))}
          className="grid grid-cols-1 sm:grid-cols-4 gap-3"
        >
          <input name="rate" required placeholder="Ej: 1250" className="input-field tabular-nums" />
          <select name="rate_type" className="input-field" defaultValue="mep">
            <option value="mep">MEP</option>
            <option value="blue">Blue / informal</option>
            <option value="oficial">Oficial</option>
            <option value="manual">Manual</option>
          </select>
          <input name="effective_date" type="date" defaultValue={todayAr()} required className="input-field" />
          <button type="submit" disabled={isPending} className="btn-primary">
            Agregar
          </button>
        </form>

        {rates.length > 0 && (
          <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
            {rates.map((r) => (
              <div key={r.id} className="flex items-center justify-between text-xs">
                <span className="text-[var(--ink-secondary)]">
                  {formatDateAr(r.effective_date)} · <span className="uppercase">{r.rate_type}</span>
                </span>
                <span className="font-medium">
                  1 USD = <MoneyText value={r.rate} decimals={2} />
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
