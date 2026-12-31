"use client";

import { useState, useTransition } from "react";
import { Check, EyeOff, RefreshCw, AlertTriangle } from "lucide-react";
import {
  confirmWorkshopPaymentAction,
  ignoreWorkshopPaymentAction,
  syncWorkshopNowAction,
} from "@/actions/finance";
import { formatDateAr } from "@/lib/dates";
import { ATTRIBUTION_LABELS } from "@/lib/labels";
import type {
  AccountBalance,
  WorkshopExpenseRow,
  WorkshopOrderRow,
  WorkshopPaymentRow,
} from "@/lib/types";
import { MoneyText, StatusBadge } from "@/components/ui/primitives";

interface SyncRunRow {
  id: string;
  mode: string;
  status: string;
  orders_seen: number;
  payments_inserted: number;
  payments_updated: number;
  expenses_synced: number;
  anomalies_count: number;
  started_at: string;
  error_message: string | null;
}

export function TallerClient({
  isConfigured,
  accounts,
  totals,
  orders,
  payments,
  expenses,
  lastRun,
}: {
  isConfigured: boolean;
  accounts: AccountBalance[];
  totals: {
    invoiced: string;
    laborBilled: string;
    partsWorkshop: string;
    partsDirect: string;
    collectedTotal: string;
    laborCollected: string;
    workshopExpenses: string;
    netLabor: string;
    outstandingLabor: string;
  };
  orders: WorkshopOrderRow[];
  payments: WorkshopPaymentRow[];
  expenses: WorkshopExpenseRow[];
  lastRun: SyncRunRow | null;
}) {
  const [subTab, setSubTab] = useState<"payments" | "orders" | "expenses">("payments");
  const [selectedAccount, setSelectedAccount] = useState<string>(accounts[0]?.id ?? "");
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback({ ok: res.ok, text: res.ok ? res.message ?? "Listo." : res.error ?? "Error." });
    });
  };

  const pendingPayments = payments.filter((p) => p.review_status === "pending_review");

  return (
    <div className="space-y-6">
      {/* Sync Header Bar */}
      <div className="surface rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">Conexión solo lectura con el taller</span>
            <StatusBadge tone={isConfigured ? "positive" : "warning"}>
              {isConfigured ? "Lista para sincronizar" : "Falta credencial del servidor"}
            </StatusBadge>
          </div>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            {lastRun
              ? `Última sincronización: ${formatDateAr(lastRun.started_at)} · ${lastRun.orders_seen} órdenes · ${lastRun.payments_inserted} cobros nuevos`
              : "Nunca se modifica, borra ni sobreescribe ningún registro de la app del taller."}
          </p>
        </div>
        <button
          type="button"
          disabled={isPending || !isConfigured}
          onClick={() => run(() => syncWorkshopNowAction())}
          className="btn-primary shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${isPending ? "animate-spin" : ""}`} />
          Sincronizar ahora
        </button>
      </div>

      {!isConfigured && (
        <div className="surface rounded-md p-4 border-amber-300 bg-[var(--accent-warning-bg)] text-xs text-[var(--accent-warning)]">
          Para activar la sincronización en vivo, agregá <code>WORKSHOP_SUPABASE_SERVICE_ROLE_KEY</code> en{" "}
          <code>.env.local</code> (solo servidor, nunca se expone al navegador). La base del taller se accede exclusivamente con consultas <code>SELECT</code>.
        </div>
      )}

      {feedback && (
        <p className={`text-xs px-3 py-2 rounded border ${feedback.ok ? "bg-[var(--accent-positive-bg)] text-[var(--accent-positive)] border-emerald-200" : "bg-[var(--accent-negative-bg)] text-[var(--accent-negative)] border-red-200"}`}>
          {feedback.text}
        </p>
      )}

      {/* Critical Distinction Panel: Invoiced vs Parts vs Labor vs Net */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface rounded-md p-4">
          <p className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">Cobrado total (bruto)</p>
          <p className="text-lg font-semibold mt-1"><MoneyText value={totals.collectedTotal} decimals={0} /></p>
          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Facturado: <MoneyText value={totals.invoiced} decimals={0} /></p>
        </div>
        <div className="surface rounded-md p-4">
          <p className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">Repuestos (NO es ganancia)</p>
          <p className="text-lg font-semibold mt-1 text-[var(--ink-secondary)]"><MoneyText value={totals.partsWorkshop} decimals={0} /></p>
          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Directo cliente: <MoneyText value={totals.partsDirect} decimals={0} /></p>
        </div>
        <div className="surface rounded-md p-4">
          <p className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">Mano de obra cobrada</p>
          <p className="text-lg font-semibold mt-1 text-[var(--accent-positive)]"><MoneyText value={totals.laborCollected} decimals={0} /></p>
          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Pendiente de cobro: <MoneyText value={totals.outstandingLabor} decimals={0} /></p>
        </div>
        <div className="surface rounded-md p-4">
          <p className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">MO neta tras gastos taller</p>
          <p className="text-lg font-semibold mt-1 text-[var(--accent-info)]"><MoneyText value={totals.netLabor} decimals={0} /></p>
          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Gastos taller: <MoneyText value={totals.workshopExpenses} decimals={0} /></p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        <div className="flex gap-1.5">
          {[
            { id: "payments", label: `Cobros (${payments.length}) · ${pendingPayments.length} pendientes` },
            { id: "orders", label: `Órdenes (${orders.length})` },
            { id: "expenses", label: `Gastos del taller (${expenses.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as "payments" | "orders" | "expenses")}
              className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                subTab === t.id
                  ? "bg-[var(--ink-primary)] text-white"
                  : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {subTab === "payments" && accounts.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--ink-muted)]">Acreditar MO en:</span>
            <select
              className="input-field py-1 px-2 text-xs w-44"
              value={selectedAccount}
              onChange={(e) => setSelectedAccount(e.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Payments Tab */}
      {subTab === "payments" && (
        <div className="surface rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 text-left text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  <th className="py-2.5 px-4 font-medium">Fecha</th>
                  <th className="py-2.5 px-4 font-medium">Orden / Cliente</th>
                  <th className="py-2.5 px-4 font-medium">Criterio</th>
                  <th className="py-2.5 px-4 font-medium text-right">Cobrado</th>
                  <th className="py-2.5 px-4 font-medium text-right">Repuestos</th>
                  <th className="py-2.5 px-4 font-medium text-right">Mano de obra</th>
                  <th className="py-2.5 px-4 font-medium text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-[var(--ink-muted)]">
                      No hay cobros importados todavía. Sincronizá el taller para traer tu historial.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => {
                    const order = p.external_workshop_orders;
                    const isPendingReview = p.review_status === "pending_review";
                    return (
                      <tr key={p.id} className="hover:bg-[var(--bg-subtle)]/35">
                        <td className="py-2.5 px-4 text-xs text-[var(--ink-secondary)] whitespace-nowrap">
                          {formatDateAr(p.payment_date_ar)}
                        </td>
                        <td className="py-2.5 px-4">
                          <p className="font-medium text-xs text-[var(--ink-primary)]">
                            {order?.client_label || `OT ${p.external_work_order_id.slice(0, 8)}`}
                            {order?.vehicle_label ? ` · ${order.vehicle_label}` : ""}
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)] truncate max-w-xs">
                            {order?.description || "—"}
                          </p>
                        </td>
                        <td className="py-2.5 px-4 text-[11px] text-[var(--ink-secondary)] whitespace-nowrap">
                          {ATTRIBUTION_LABELS[p.attribution_strategy] ?? p.attribution_strategy}
                        </td>
                        <td className="py-2.5 px-4 text-right font-medium text-xs">
                          <MoneyText value={p.amount} decimals={0} />
                        </td>
                        <td className="py-2.5 px-4 text-right text-xs text-[var(--ink-secondary)]">
                          <MoneyText value={p.parts_amount} decimals={0} />
                        </td>
                        <td className="py-2.5 px-4 text-right text-xs font-semibold text-[var(--accent-positive)]">
                          {isPendingReview ? (
                            <input
                              className="input-field py-1 px-2 text-xs tabular-nums text-right w-28 inline-block"
                              placeholder={p.labor_amount}
                              value={overrides[p.id] ?? p.labor_amount}
                              onChange={(e) =>
                                setOverrides((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                            />
                          ) : (
                            <MoneyText value={p.labor_amount} decimals={0} />
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {isPendingReview ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isPending || !selectedAccount}
                                onClick={() =>
                                  run(() =>
                                    confirmWorkshopPaymentAction({
                                      workshopPaymentId: p.id,
                                      accountId: selectedAccount,
                                      overrideLaborAmount: overrides[p.id] ?? null,
                                    })
                                  )
                                }
                                className="btn-primary py-1 px-2 text-xs"
                                title="Confirmar e ingresar mano de obra"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => run(() => ignoreWorkshopPaymentAction(p.id))}
                                className="btn-secondary py-1 px-2 text-xs"
                                title="Ignorar"
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <StatusBadge tone={p.review_status === "confirmed" ? "positive" : "neutral"}>
                              {p.review_status === "confirmed" ? "Confirmado" : "Ignorado"}
                            </StatusBadge>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Orders Tab */}
      {subTab === "orders" && (
        <div className="surface rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 text-left text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  <th className="py-2.5 px-4 font-medium">Estado</th>
                  <th className="py-2.5 px-4 font-medium">Cliente / Vehículo</th>
                  <th className="py-2.5 px-4 font-medium text-right">Facturable</th>
                  <th className="py-2.5 px-4 font-medium text-right">Mano de obra</th>
                  <th className="py-2.5 px-4 font-medium text-right">Repuestos taller</th>
                  <th className="py-2.5 px-4 font-medium text-right">Cobrado</th>
                  <th className="py-2.5 px-4 font-medium text-right">MO pendiente</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <StatusBadge tone={o.status === "Finalizado" ? "positive" : "info"}>
                        {o.status}
                      </StatusBadge>
                      {o.has_anomaly && (
                        <span className="ml-1.5 inline-flex" title={o.anomaly_note ?? ""}>
                          <AlertTriangle className="w-3.5 h-3.5 text-[var(--accent-warning)]" />
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <p className="font-medium">{o.client_label || `OT ${o.external_work_order_id.slice(0, 8)}`}</p>
                      <p className="text-[11px] text-[var(--ink-muted)]">{o.vehicle_label || o.description}</p>
                    </td>
                    <td className="py-2.5 px-4 text-right text-xs"><MoneyText value={o.billable_total} decimals={0} /></td>
                    <td className="py-2.5 px-4 text-right text-xs"><MoneyText value={o.labor_billed} decimals={0} /></td>
                    <td className="py-2.5 px-4 text-right text-xs text-[var(--ink-secondary)]"><MoneyText value={o.parts_workshop_billed} decimals={0} /></td>
                    <td className="py-2.5 px-4 text-right text-xs"><MoneyText value={o.total_paid} decimals={0} /></td>
                    <td className="py-2.5 px-4 text-right text-xs font-medium text-[var(--accent-warning)]">
                      <MoneyText value={o.outstanding_labor} decimals={0} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Workshop Operating Expenses Tab */}
      {subTab === "expenses" && (
        <div className="surface rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border-hairline)] text-xs text-[var(--ink-secondary)]">
            Gastos operativos importados en modo solo lectura desde <code>public.gastos</code> del taller (separados de tus gastos personales).
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 text-left text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  <th className="py-2.5 px-4 font-medium">Fecha</th>
                  <th className="py-2.5 px-4 font-medium">Descripción</th>
                  <th className="py-2.5 px-4 font-medium">Categoría</th>
                  <th className="py-2.5 px-4 font-medium">Tipo</th>
                  <th className="py-2.5 px-4 font-medium text-right">Monto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {expenses.map((g) => (
                  <tr key={g.id}>
                    <td className="py-2.5 px-4 text-xs text-[var(--ink-secondary)]">{formatDateAr(g.expense_date_ar)}</td>
                    <td className="py-2.5 px-4 text-xs font-medium">{g.description}</td>
                    <td className="py-2.5 px-4 text-xs text-[var(--ink-secondary)]">{g.category}</td>
                    <td className="py-2.5 px-4">
                      <StatusBadge tone={g.is_fixed ? "warning" : "neutral"}>
                        {g.is_fixed ? "Fijo" : "Variable"}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-4 text-right text-xs font-medium text-[var(--accent-negative)]">
                      <MoneyText value={g.amount} decimals={0} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
