"use client";

import { useState, useTransition } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";
import {
  confirmAllocationProposalAction,
  createAllocationRuleAction,
  createFundAction,
  createFundMovementAction,
  createGoalAction,
  deleteAllocationRuleAction,
  dismissAllocationProposalAction,
  toggleAllocationRuleAction,
} from "@/actions/finance";
import { FUND_TYPE_LABELS, RULE_TYPE_LABELS } from "@/lib/labels";
import type { CurrencySummary, FundBalance, FundType } from "@/lib/types";
import { MoneyText, StatusBadge } from "@/components/ui/primitives";
import { D } from "@/lib/money";

interface RuleRow {
  id: string;
  name: string;
  fund_id: string;
  currency: "ARS" | "USD";
  rule_type: string;
  value: string;
  percentage_base: "gross" | "remaining";
  priority: number;
  condition_config: { cover_upcoming_commitments?: boolean; respect_fund_target?: boolean } | null;
  is_active: boolean;
  funds?: { name: string } | null;
}

interface ProposalRow {
  id: string;
  currency: "ARS" | "USD";
  income_amount: string;
  allocated_total: string;
  unallocated_remainder: string;
  status: string;
  created_at: string;
  transactions?: { description: string; tx_date: string } | null;
  allocation_proposal_items: Array<{
    id: string;
    fund_id: string;
    suggested_amount: string;
    reason: string;
    funds?: { name: string } | null;
  }>;
}

interface GoalRow {
  id: string;
  fund_id: string | null;
  name: string;
  currency: "ARS" | "USD";
  target_amount: string;
  target_date: string | null;
  priority: number;
}

export function FondosClient({
  arsSummary,
  funds,
  rules,
  proposals,
  goals,
}: {
  arsSummary: CurrencySummary | null;
  funds: FundBalance[];
  rules: RuleRow[];
  proposals: ProposalRow[];
  goals: GoalRow[];
}) {
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [draftAmounts, setDraftAmounts] = useState<Record<string, Record<string, string>>>({});
  const [showNewFund, setShowNewFund] = useState(false);
  const [showNewRule, setShowNewRule] = useState(false);
  const [showNewGoal, setShowNewGoal] = useState(false);

  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback({ ok: res.ok, text: res.ok ? res.message ?? "Actualizado." : res.error ?? "Error." });
    });
  };

  const getDraftAmount = (proposalId: string, itemId: string, fallback: string) =>
    draftAmounts[proposalId]?.[itemId] ?? fallback;

  const setDraftAmount = (proposalId: string, itemId: string, value: string) =>
    setDraftAmounts((prev) => ({
      ...prev,
      [proposalId]: { ...(prev[proposalId] ?? {}), [itemId]: value },
    }));

  const fundMap = new Map(funds.map((f) => [f.id, f]));

  return (
    <div className="space-y-6">
      {/* Accounting distinction strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="surface rounded-md p-4">
          <p className="text-xs text-[var(--ink-muted)]">Saldo líquido real (ARS)</p>
          <p className="text-xl font-semibold mt-1">
            <MoneyText value={arsSummary?.total_liquid ?? "0"} decimals={0} />
          </p>
        </div>
        <div className="surface rounded-md p-4">
          <p className="text-xs text-[var(--ink-muted)]">Total reservado en fondos</p>
          <p className="text-xl font-semibold mt-1 text-[var(--accent-warning)]">
            <MoneyText value={arsSummary?.total_reserved ?? "0"} decimals={0} />
          </p>
        </div>
        <div className="surface rounded-md p-4">
          <p className="text-xs text-[var(--ink-muted)]">Plata libre para gastar</p>
          <p className={`text-xl font-semibold mt-1 ${D(arsSummary?.freely_available ?? "0").lt(0) ? "text-[var(--accent-negative)]" : "text-[var(--accent-positive)]"}`}>
            <MoneyText value={arsSummary?.freely_available ?? "0"} decimals={0} />
          </p>
        </div>
      </div>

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

      {/* Pending Allocation Proposals */}
      {proposals.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Propuestas de asignación pendientes ({proposals.length})
          </h2>
          {proposals.map((prop) => (
            <div key={prop.id} className="surface rounded-md p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">
                    {prop.transactions?.description ?? "Ingreso confirmado"}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Ingreso: <MoneyText value={prop.income_amount} currency={prop.currency} decimals={0} /> · Asignar a un fondo NO es un gasto
                  </p>
                </div>
                <StatusBadge tone="info">Por confirmar</StatusBadge>
              </div>

              <div className="space-y-2">
                {prop.allocation_proposal_items.map((item) => (
                  <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 border-t border-[var(--border-hairline)]">
                    <div>
                      <p className="text-sm font-medium">{item.funds?.name ?? "Fondo"}</p>
                      <p className="text-xs text-[var(--ink-muted)]">{item.reason}</p>
                    </div>
                    <input
                      className="input-field tabular-nums sm:w-40 text-right"
                      value={getDraftAmount(prop.id, item.id, item.suggested_amount)}
                      onChange={(e) => setDraftAmount(prop.id, item.id, e.target.value)}
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => run(() => dismissAllocationProposalAction(prop.id))}
                  className="btn-secondary"
                >
                  <X className="w-3.5 h-3.5" />
                  Descartar
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    run(() =>
                      confirmAllocationProposalAction({
                        proposalId: prop.id,
                        items: prop.allocation_proposal_items.map((it) => ({
                          item_id: it.id,
                          fund_id: it.fund_id,
                          amount: getDraftAmount(prop.id, it.id, it.suggested_amount),
                          reason: it.reason,
                        })),
                      })
                    )
                  }
                  className="btn-primary"
                >
                  <Check className="w-3.5 h-3.5" />
                  Confirmar asignación
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Virtual Funds Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Sobres / fondos virtuales ({funds.length})
          </h2>
          <button type="button" onClick={() => setShowNewFund((s) => !s)} className="btn-secondary text-xs py-1.5 px-3">
            <Plus className="w-3.5 h-3.5" />
            Nuevo fondo
          </button>
        </div>

        {showNewFund && (
          <form
            action={(fd) => {
              run(() => createFundAction(fd));
              setShowNewFund(false);
            }}
            className="surface rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <input name="name" required placeholder="Nombre del fondo" className="input-field" />
            <select name="fund_type" className="input-field" defaultValue="savings">
              {Object.entries(FUND_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select name="currency" className="input-field" defaultValue="ARS">
              <option value="ARS">ARS</option>
              <option value="USD">USD</option>
            </select>
            <input name="target_amount" placeholder="Meta opcional" className="input-field tabular-nums" />
            <input name="max_cap_amount" placeholder="Tope máximo opcional" className="input-field tabular-nums" />
            <div className="lg:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewFund(false)} className="btn-secondary">
                Cancelar
              </button>
              <button type="submit" disabled={isPending} className="btn-primary">
                Crear fondo
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {funds.map((fund) => {
            const target = fund.target_amount ? Number(fund.target_amount) : 0;
            const bal = Number(fund.current_balance);
            const pct = target > 0 ? Math.min(100, Math.max(0, Math.round((bal / target) * 100))) : null;
            return (
              <div key={fund.id} className="surface rounded-md p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{fund.name}</p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {FUND_TYPE_LABELS[fund.fund_type as FundType] ?? fund.fund_type}
                    </p>
                  </div>
                  <StatusBadge tone={fund.is_savings ? "info" : "neutral"}>
                    {fund.currency}
                  </StatusBadge>
                </div>

                <div>
                  <p className="text-xl font-semibold">
                    <MoneyText value={fund.current_balance} currency={fund.currency} decimals={0} />
                  </p>
                  {pct !== null && (
                    <div className="mt-2">
                      <div className="h-1.5 bg-[var(--bg-subtle)] rounded overflow-hidden">
                        <div className="h-full bg-[var(--accent-positive)]" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-[11px] text-[var(--ink-muted)] mt-1 tabular-nums">
                        {pct}% de <MoneyText value={fund.target_amount} currency={fund.currency} decimals={0} />
                      </p>
                    </div>
                  )}
                </div>

                <form
                  action={(fd) => {
                    fd.set("fund_id", fund.id);
                    run(() => createFundMovementAction(fd));
                  }}
                  className="flex gap-1.5 pt-2 border-t border-[var(--border-hairline)]"
                >
                  <select name="movement_type" className="input-field py-1 px-2 text-xs w-28">
                    <option value="allocate">Reservar</option>
                    <option value="release">Liberar</option>
                  </select>
                  <input
                    name="amount"
                    required
                    placeholder="Monto"
                    className="input-field py-1 px-2 text-xs tabular-nums"
                  />
                  <button type="submit" disabled={isPending} className="btn-secondary py-1 px-2.5 text-xs shrink-0">
                    OK
                  </button>
                </form>
              </div>
            );
          })}
        </div>
      </section>

      {/* Allocation Rules */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Reglas de asignación automática ({rules.length})
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              Se evalúan por orden de prioridad cada vez que confirmás un ingreso.
            </p>
          </div>
          <button type="button" onClick={() => setShowNewRule((s) => !s)} className="btn-secondary text-xs py-1.5 px-3">
            <Plus className="w-3.5 h-3.5" />
            Nueva regla
          </button>
        </div>

        {showNewRule && (
          <form
            action={(fd) => {
              run(() => createAllocationRuleAction(fd));
              setShowNewRule(false);
            }}
            className="surface rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <input name="name" required placeholder="Ej: Reserva emergencia" className="input-field" />
            <select name="fund_id" required className="input-field">
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.currency})
                </option>
              ))}
            </select>
            <select name="rule_type" className="input-field" defaultValue="percentage">
              <option value="percentage">Porcentaje</option>
              <option value="fixed">Monto fijo</option>
              <option value="conditional">Condicional (cubrir compromisos / meta)</option>
              <option value="priority">Por prioridad</option>
            </select>
            <input name="value" placeholder="Valor (% o $)" defaultValue="20" className="input-field tabular-nums" />
            <select name="percentage_base" className="input-field" defaultValue="gross">
              <option value="gross">Sobre ingreso bruto</option>
              <option value="remaining">Sobre remanente</option>
            </select>
            <input name="priority" type="number" defaultValue={20} placeholder="Prioridad (10 = primero)" className="input-field tabular-nums" />
            <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <input name="cover_upcoming_commitments" type="checkbox" />
              Cubrir compromisos 30d
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <input name="respect_fund_target" type="checkbox" />
              Tope = meta del fondo
            </label>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewRule(false)} className="btn-secondary">
                Cancelar
              </button>
              <button type="submit" disabled={isPending} className="btn-primary">
                Guardar regla
              </button>
            </div>
          </form>
        )}

        <div className="surface rounded-md overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 text-left text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2.5 px-4 font-medium">Prio.</th>
                <th className="py-2.5 px-4 font-medium">Regla</th>
                <th className="py-2.5 px-4 font-medium">Fondo destino</th>
                <th className="py-2.5 px-4 font-medium">Tipo</th>
                <th className="py-2.5 px-4 font-medium text-right">Valor</th>
                <th className="py-2.5 px-4 font-medium text-right">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {rules.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[var(--ink-muted)]">
                    Creá reglas para que Guita sugiera automáticamente cuánto reservar en cada ingreso.
                  </td>
                </tr>
              ) : (
                rules.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 tabular-nums text-xs text-[var(--ink-muted)]">{r.priority}</td>
                    <td className="py-2.5 px-4 font-medium">{r.name}</td>
                    <td className="py-2.5 px-4 text-xs text-[var(--ink-secondary)]">{r.funds?.name ?? "—"}</td>
                    <td className="py-2.5 px-4 text-xs text-[var(--ink-secondary)]">
                      {RULE_TYPE_LABELS[r.rule_type] ?? r.rule_type}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-xs font-medium">
                      {r.rule_type === "fixed"
                        ? <MoneyText value={r.value} currency={r.currency} decimals={0} />
                        : `${Number(r.value)}%`}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => run(() => toggleAllocationRuleAction(r.id, !r.is_active))}
                          className={`text-[11px] font-medium px-2 py-0.5 rounded border cursor-pointer ${
                            r.is_active
                              ? "bg-[var(--accent-positive-bg)] text-[var(--accent-positive)] border-emerald-200"
                              : "bg-[var(--bg-subtle)] text-[var(--ink-muted)] border-[var(--border-hairline)]"
                          }`}
                        >
                          {r.is_active ? "Activa" : "Pausada"}
                        </button>
                        <button
                          type="button"
                          onClick={() => run(() => deleteAllocationRuleAction(r.id))}
                          className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent-negative)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Financial Goals */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Metas financieras ({goals.length})
          </h2>
          <button type="button" onClick={() => setShowNewGoal((s) => !s)} className="btn-secondary text-xs py-1.5 px-3">
            <Plus className="w-3.5 h-3.5" />
            Nueva meta
          </button>
        </div>

        {showNewGoal && (
          <form
            action={(fd) => {
              run(() => createGoalAction(fd));
              setShowNewGoal(false);
            }}
            className="surface rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <input name="name" required placeholder="Ej: Fondo 6 meses de gastos" className="input-field" />
            <input name="target_amount" required placeholder="Objetivo" className="input-field tabular-nums" />
            <select name="fund_id" className="input-field">
              <option value="">Sin fondo vinculado</option>
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.currency})
                </option>
              ))}
            </select>
            <input name="target_date" type="date" className="input-field" />
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewGoal(false)} className="btn-secondary">
                Cancelar
              </button>
              <button type="submit" disabled={isPending} className="btn-primary">
                Crear meta
              </button>
            </div>
          </form>
        )}

        {goals.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {goals.map((g) => {
              const current = g.fund_id ? Number(fundMap.get(g.fund_id)?.current_balance ?? 0) : 0;
              const target = Number(g.target_amount);
              const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
              return (
                <div key={g.id} className="surface rounded-md p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">{g.name}</p>
                    <span className="text-xs tabular-nums text-[var(--ink-muted)]">{pct}%</span>
                  </div>
                  <div className="h-1.5 bg-[var(--bg-subtle)] rounded overflow-hidden">
                    <div className="h-full bg-[var(--accent-info)]" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                    <MoneyText value={current} currency={g.currency} decimals={0} /> de{" "}
                    <MoneyText value={target} currency={g.currency} decimals={0} />
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
