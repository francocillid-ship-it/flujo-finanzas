"use client";

import { useState, useTransition } from "react";
import { Archive, Plus } from "lucide-react";
import { archiveAccountAction, createAccountAction } from "@/actions/finance";
import { ACCOUNT_TYPE_LABELS } from "@/lib/labels";
import type { AccountBalance, AccountType } from "@/lib/types";
import { MoneyText, StatusBadge } from "@/components/ui/primitives";

export function CuentasClient({ accounts }: { accounts: AccountBalance[] }) {
  const [showForm, setShowForm] = useState(false);
  const [selectedType, setSelectedType] = useState<AccountType>("bank");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const liquid = accounts.filter((a) => a.account_type !== "credit_card");
  const cards = accounts.filter((a) => a.account_type === "credit_card");

  const submitCreate = (fd: FormData) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await createAccountAction(fd);
      setFeedback({ ok: res.ok, text: res.ok ? res.message ?? "Cuenta creada." : res.error ?? "Error." });
      if (res.ok) setShowForm(false);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[var(--ink-secondary)]">
          Las cuentas reales guardan tu dinero efectivo. Los fondos o sobres virtuales se gestionan aparte.
        </p>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="btn-primary shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nueva cuenta
        </button>
      </div>

      {showForm && (
        <form action={submitCreate} className="surface rounded-md p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1">Nombre</label>
            <input name="name" required placeholder="Ej: Banco Galicia ARS" className="input-field" />
          </div>
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1">Tipo de cuenta</label>
            <select
              name="account_type"
              className="input-field"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as AccountType)}
            >
              {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1">Moneda</label>
            <select name="currency" className="input-field" defaultValue="ARS">
              <option value="ARS">ARS (Pesos argentinos)</option>
              <option value="USD">USD (Dólares)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1">Saldo inicial</label>
            <input name="initial_balance" placeholder="0,00" className="input-field tabular-nums" />
          </div>
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1">Entidad (opcional)</label>
            <input name="institution" placeholder="Ej: Mercado Pago, Galicia" className="input-field" />
          </div>
          <div>
            <label className="block text-xs text-[var(--ink-secondary)] mb-1">Últimos 4 dígitos</label>
            <input name="last_four" maxLength={4} placeholder="1234" className="input-field tabular-nums" />
          </div>

          {selectedType === "credit_card" && (
            <>
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">Límite</label>
                <input name="credit_limit" placeholder="0,00" className="input-field tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">Día de cierre</label>
                <input name="closing_day" type="number" min={1} max={31} defaultValue={25} className="input-field tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">Día de vencimiento</label>
                <input name="due_day" type="number" min={1} max={31} defaultValue={5} className="input-field tabular-nums" />
              </div>
            </>
          )}

          <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={isPending} className="btn-primary">
              {isPending ? "Guardando..." : "Guardar cuenta"}
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <p
          className={`text-xs px-3 py-2 rounded border ${
            feedback.ok
              ? "bg-[var(--accent-positive-bg)] text-[var(--accent-positive)] border-emerald-200"
              : "bg-[var(--accent-negative-bg)] text-[var(--accent-negative)] border-red-200"
          }`}
        >
          {feedback.text}
        </p>
      )}

      {/* Liquid Accounts */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Cuentas líquidas y billeteras ({liquid.length})
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {liquid.map((acc) => (
            <div key={acc.id} className="surface rounded-md p-4 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[var(--ink-primary)]">{acc.name}</p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {ACCOUNT_TYPE_LABELS[acc.account_type]}
                    {acc.last_four ? ` · •••• ${acc.last_four}` : ""}
                  </p>
                </div>
                <StatusBadge tone={acc.currency === "USD" ? "info" : "neutral"}>
                  {acc.currency}
                </StatusBadge>
              </div>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-xl font-semibold">
                    <MoneyText value={acc.current_balance} currency={acc.currency} />
                  </p>
                  {Number(acc.pending_delta) !== 0 && (
                    <p className="text-[11px] text-[var(--accent-warning)] mt-0.5">
                      Pendiente: <MoneyText value={acc.pending_delta} currency={acc.currency} showSign />
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  title="Archivar cuenta"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      await archiveAccountAction(acc.id);
                    })
                  }
                  className="p-1.5 rounded text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Credit Cards */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Tarjetas de crédito ({cards.length})
        </h2>
        {cards.length === 0 ? (
          <div className="surface rounded-md p-6 text-xs text-[var(--ink-muted)]">
            No tenés tarjetas cargadas. Agregá una con tipo &ldquo;Tarjeta de crédito&rdquo; para llevar consumos y resúmenes sin duplicar gastos.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {cards.map((acc) => (
              <div key={acc.id} className="surface rounded-md p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-semibold">{acc.name}</p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {acc.institution ?? "Tarjeta"}
                      {acc.last_four ? ` · •••• ${acc.last_four}` : ""}
                    </p>
                  </div>
                  <StatusBadge tone="warning">{acc.currency}</StatusBadge>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--ink-muted)]">Saldo / deuda actual</p>
                  <p className={`text-xl font-semibold ${Number(acc.current_balance) < 0 ? "text-[var(--accent-negative)]" : ""}`}>
                    <MoneyText value={acc.current_balance} currency={acc.currency} />
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
