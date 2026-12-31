"use client";

import { useState, useTransition } from "react";
import { Check, Trash2 } from "lucide-react";
import {
  confirmTransactionStatusAction,
  createInstallmentPlanAction,
  createTransactionAction,
  createTransferAction,
  deleteTransactionAction,
  payCreditCardAction,
} from "@/actions/finance";
import { formatDateAr, todayAr } from "@/lib/dates";
import { INCOME_SOURCE_LABELS, TX_STATUS_LABELS, TX_TYPE_LABELS } from "@/lib/labels";
import type { AccountBalance, CategoryRow, TransactionRow } from "@/lib/types";
import { MoneyText, StatusBadge } from "@/components/ui/primitives";

type TabMode = "income" | "expense" | "transfer" | "installments" | "card_payment";

export function MovimientosClient({
  accounts,
  categories,
  transactions,
}: {
  accounts: AccountBalance[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
}) {
  const [tab, setTab] = useState<TabMode>("expense");
  const [filterType, setFilterType] = useState<string>("all");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const liquidAccounts = accounts.filter((a) => a.account_type !== "credit_card");
  const cardAccounts = accounts.filter((a) => a.account_type === "credit_card");
  const incomeCategories = categories.filter((c) => c.kind === "income" || c.kind === "both");
  const expenseCategories = categories.filter((c) => c.kind === "expense" || c.kind === "both");

  const runAction = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback({ ok: res.ok, text: res.ok ? res.message ?? "Guardado." : res.error ?? "Error." });
    });
  };

  const filtered = transactions.filter((t) => {
    if (filterType === "all") return true;
    if (filterType === "transfer_out") {
      return t.tx_type === "transfer_out" || t.tx_type === "transfer_in";
    }
    return t.tx_type === filterType;
  });

  return (
    <div className="space-y-6">
      {/* Quick Entry Panel */}
      <div className="surface rounded-md p-5">
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-hairline)] pb-3 mb-4">
          {[
            { id: "expense", label: "Gasto" },
            { id: "income", label: "Ingreso" },
            { id: "transfer", label: "Transferencia" },
            { id: "installments", label: "Cuotas" },
            { id: "card_payment", label: "Pagar resumen" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id as TabMode);
                setFeedback(null);
              }}
              className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer transition-colors ${
                tab === item.id
                  ? "bg-[var(--ink-primary)] text-white"
                  : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {(tab === "income" || tab === "expense") && (
          <form
            action={(fd) => {
              fd.set("tx_type", tab);
              runAction(() => createTransactionAction(fd));
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Monto</label>
              <input name="amount" required placeholder="Ej: 45000,00" className="input-field tabular-nums" />
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Cuenta</label>
              <select name="account_id" required className="input-field">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Categoría</label>
              <select name="category_id" className="input-field">
                <option value="">Sin categoría</option>
                {(tab === "income" ? incomeCategories : expenseCategories).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Fecha</label>
              <input name="tx_date" type="date" defaultValue={todayAr()} required className="input-field" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Descripción</label>
              <input
                name="description"
                required
                placeholder={tab === "income" ? "Ej: Trabajo particular" : "Ej: Supermercado"}
                className="input-field"
              />
            </div>
            {tab === "income" && (
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">Origen</label>
                <select name="income_source" className="input-field" defaultValue="personal">
                  {Object.entries(INCOME_SOURCE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Estado</label>
              <select name="status" className="input-field" defaultValue="confirmed">
                <option value="confirmed">Confirmado</option>
                <option value="pending">Pendiente</option>
                <option value="planned">Proyectado</option>
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between pt-1">
              <p className="text-[11px] text-[var(--ink-muted)]">
                {tab === "income"
                  ? "Si está confirmado, el motor de asignación genera una propuesta para tus fondos."
                  : "Los gastos con tarjeta se computan en la fecha de compra, nunca al pagar el resumen."}
              </p>
              <button type="submit" disabled={isPending} className="btn-primary">
                {isPending ? "Guardando..." : tab === "income" ? "Guardar ingreso" : "Guardar gasto"}
              </button>
            </div>
          </form>
        )}

        {tab === "transfer" && (
          <form
            action={(fd) => runAction(() => createTransferAction(fd))}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Cuenta origen</label>
              <select name="from_account_id" required className="input-field">
                {liquidAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Cuenta destino</label>
              <select name="to_account_id" required className="input-field">
                {liquidAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Monto</label>
              <input name="amount" required placeholder="Ej: 100000" className="input-field tabular-nums" />
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Fecha</label>
              <input name="tx_date" type="date" defaultValue={todayAr()} required className="input-field" />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Descripción</label>
              <input name="description" defaultValue="Transferencia entre cuentas" className="input-field" />
            </div>
            <div className="flex items-end justify-end">
              <button type="submit" disabled={isPending} className="btn-primary w-full">
                Transferir
              </button>
            </div>
            <p className="sm:col-span-2 lg:col-span-4 text-[11px] text-[var(--ink-muted)]">
              Regla contable: las transferencias internas no se contabilizan como ingresos ni gastos.
            </p>
          </form>
        )}

        {tab === "installments" && (
          <form
            action={(fd) => runAction(() => createInstallmentPlanAction(fd))}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Monto total</label>
              <input name="total_amount" required placeholder="Ej: 300000" className="input-field tabular-nums" />
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Cantidad de cuotas</label>
              <input name="installment_count" type="number" min={1} max={120} defaultValue={3} required className="input-field tabular-nums" />
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Cuenta / tarjeta</label>
              <select name="account_id" required className="input-field">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Primera cuota</label>
              <input name="start_date" type="date" defaultValue={todayAr()} required className="input-field" />
            </div>
            <div>
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Categoría</label>
              <select name="category_id" className="input-field">
                <option value="">Sin categoría</option>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-[var(--ink-secondary)] mb-1">Descripción</label>
              <input name="description" required placeholder="Ej: Escáner automotriz" className="input-field" />
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={isPending} className="btn-primary w-full">
                Crear cuotas
              </button>
            </div>
          </form>
        )}

        {tab === "card_payment" && (
          cardAccounts.length === 0 ? (
            <p className="text-xs text-[var(--ink-secondary)]">
              Todavía no creaste ninguna cuenta de tipo Tarjeta de crédito. Creala en la sección Cuentas.
            </p>
          ) : (
            <form
              action={(fd) => runAction(() => payCreditCardAction(fd))}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">Pagar desde</label>
                <select name="from_account_id" required className="input-field">
                  {liquidAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">Tarjeta</label>
                <select name="card_account_id" required className="input-field">
                  {cardAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">Monto del resumen</label>
                <input name="amount" required placeholder="Ej: 180000" className="input-field tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-[var(--ink-secondary)] mb-1">Fecha</label>
                <input name="tx_date" type="date" defaultValue={todayAr()} required className="input-field" />
              </div>
              <div className="sm:col-span-3">
                <p className="text-[11px] text-[var(--ink-muted)] mt-2">
                  El pago de resumen se registra como transferencia interna para evitar duplicar gastos ya cargados en la tarjeta.
                </p>
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={isPending} className="btn-primary w-full">
                  Registrar pago
                </button>
              </div>
            </form>
          )
        )}

        {feedback && (
          <p
            className={`mt-3 text-xs px-3 py-2 rounded border ${
              feedback.ok
                ? "bg-[var(--accent-positive-bg)] text-[var(--accent-positive)] border-emerald-200"
                : "bg-[var(--accent-negative-bg)] text-[var(--accent-negative)] border-red-200"
            }`}
          >
            {feedback.text}
          </p>
        )}
      </div>

      {/* Filters + Ledger Table */}
      <div className="surface rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Historial de movimientos ({filtered.length})</h2>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "all", label: "Todos" },
              { id: "income", label: "Ingresos" },
              { id: "expense", label: "Gastos" },
              { id: "transfer_out", label: "Transferencias" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterType(f.id)}
                className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                  filterType === f.id
                    ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-medium"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 text-left text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2.5 px-4 font-medium">Fecha</th>
                <th className="py-2.5 px-4 font-medium">Descripción</th>
                <th className="py-2.5 px-4 font-medium">Cuenta</th>
                <th className="py-2.5 px-4 font-medium">Tipo</th>
                <th className="py-2.5 px-4 font-medium">Estado</th>
                <th className="py-2.5 px-4 font-medium text-right">Monto</th>
                <th className="py-2.5 px-4 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-[var(--ink-muted)]">
                    No hay movimientos para este filtro.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const isPos = tx.tx_type === "income" || tx.tx_type === "transfer_in";
                  const isTransfer = tx.tx_type === "transfer_in" || tx.tx_type === "transfer_out";
                  return (
                    <tr key={tx.id} className="hover:bg-[var(--bg-subtle)]/35">
                      <td className="py-2.5 px-4 text-xs text-[var(--ink-secondary)] whitespace-nowrap">
                        {formatDateAr(tx.tx_date)}
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-medium text-[var(--ink-primary)]">{tx.description}</p>
                        {tx.categories?.name && (
                          <p className="text-[11px] text-[var(--ink-muted)]">{tx.categories.name}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[var(--ink-secondary)] whitespace-nowrap">
                        {tx.accounts?.name ?? "—"}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusBadge tone={isTransfer ? "neutral" : isPos ? "positive" : "negative"}>
                          {TX_TYPE_LABELS[tx.tx_type]}
                        </StatusBadge>
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusBadge
                          tone={
                            tx.status === "confirmed"
                              ? "positive"
                              : tx.status === "pending"
                              ? "warning"
                              : "info"
                          }
                        >
                          {TX_STATUS_LABELS[tx.status]}
                        </StatusBadge>
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-medium whitespace-nowrap ${
                          isTransfer
                            ? "text-[var(--ink-secondary)]"
                            : isPos
                            ? "text-[var(--accent-positive)]"
                            : "text-[var(--accent-negative)]"
                        }`}
                      >
                        <MoneyText
                          value={tx.signed_amount}
                          currency={tx.currency}
                          showSign={!isTransfer}
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {tx.status !== "confirmed" && (
                            <button
                              type="button"
                              title="Confirmar"
                              disabled={isPending}
                              onClick={() => runAction(() => confirmTransactionStatusAction(tx.id, "confirmed"))}
                              className="p-1.5 rounded hover:bg-[var(--bg-subtle)] text-[var(--accent-positive)] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Eliminar"
                            disabled={isPending}
                            onClick={() => runAction(() => deleteTransactionAction(tx.id))}
                            className="p-1.5 rounded hover:bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--accent-negative)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
