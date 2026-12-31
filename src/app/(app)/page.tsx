import Link from "next/link";
import { AlertCircle, ArrowRight, Calendar, TrendingUp } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { D, sumD, toNumber2 } from "@/lib/money";
import {
  addDaysIso,
  currentMonthKeyAr,
  formatDateAr,
  formatMonthLabelAr,
  formatShortDateAr,
  monthKeyAr,
  todayAr,
} from "@/lib/dates";
import { MoneyText, PageHeader, StatTile, StatusBadge } from "@/components/ui/primitives";
import {
  BalanceEvolutionChart,
  CategoryBreakdownChart,
  IncomeVsExpenseChart,
  type BalanceEvolutionPoint,
  type CategorySlice,
  type MonthlyCashflowPoint,
} from "@/components/charts/DashboardCharts";
import type { CurrencySummary, FundBalance } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const today = todayAr();
  const currentMonth = currentMonthKeyAr();
  const in30Days = addDaysIso(today, 30);

  const [
    { data: summariesRaw },
    { data: txRaw },
    { data: fundsRaw },
    { data: goalsRaw },
    { data: scheduledRaw },
    { data: pendingProposalsRaw },
    { data: pendingWorkshopPaymentsRaw },
    { data: workshopOrdersRaw },
  ] = await Promise.all([
    supabase.from("v_currency_summary").select("*").eq("user_id", user.id),
    supabase
      .from("transactions")
      .select("tx_type, currency, amount, signed_amount, tx_date, status, categories(name, color)")
      .eq("user_id", user.id)
      .in("status", ["confirmed", "pending"])
      .order("tx_date", { ascending: true }),
    supabase
      .from("v_fund_balances")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_archived", false)
      .order("sort_order", { ascending: true }),
    supabase
      .from("financial_goals")
      .select("id, name, target_amount, currency, fund_id, status")
      .eq("user_id", user.id)
      .eq("status", "active"),
    supabase
      .from("scheduled_items")
      .select("id, name, amount, currency, item_type, next_due_date, is_mandatory")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .eq("status", "active")
      .lte("next_due_date", in30Days)
      .order("next_due_date", { ascending: true }),
    supabase
      .from("allocation_proposals")
      .select("id, income_amount, currency")
      .eq("user_id", user.id)
      .eq("status", "pending"),
    supabase
      .from("external_workshop_payments")
      .select("id, labor_amount, amount")
      .eq("user_id", user.id)
      .eq("review_status", "pending_review"),
    supabase
      .from("external_workshop_orders")
      .select("status, outstanding_labor")
      .eq("user_id", user.id),
  ]);

  const summaries = (summariesRaw ?? []) as CurrencySummary[];
  const ars = summaries.find((s) => s.currency === "ARS") ?? {
    total_liquid: "0",
    total_reserved: "0",
    freely_available: "0",
    total_savings: "0",
    credit_card_debt: "0",
    net_liquid_position: "0",
  };
  const usd = summaries.find((s) => s.currency === "USD") ?? {
    total_liquid: "0",
    total_reserved: "0",
    freely_available: "0",
    total_savings: "0",
    credit_card_debt: "0",
    net_liquid_position: "0",
  };

  const txs = txRaw ?? [];
  const arsConfirmed = txs.filter((t) => t.currency === "ARS" && t.status === "confirmed");

  // Current month income/expenses (excludes transfers!)
  const monthlyIncome = sumD(
    arsConfirmed
      .filter((t) => t.tx_type === "income" && monthKeyAr(t.tx_date) === currentMonth)
      .map((t) => t.amount)
  );
  const monthlyExpenses = sumD(
    arsConfirmed
      .filter((t) => t.tx_type === "expense" && monthKeyAr(t.tx_date) === currentMonth)
      .map((t) => t.amount)
  );

  // Upcoming commitments & expected income (30 days)
  const scheduled = scheduledRaw ?? [];
  const upcomingCommitments = sumD(
    scheduled
      .filter(
        (s) =>
          s.currency === "ARS" &&
          s.is_mandatory &&
          (s.item_type === "recurring_expense" || s.item_type === "scheduled_payment")
      )
      .map((s) => s.amount)
  );
  const scheduledExpectedIncome = sumD(
    scheduled
      .filter((s) => s.currency === "ARS" && s.item_type === "recurring_income")
      .map((s) => s.amount)
  );
  const workshopExpectedLabor = sumD(
    (workshopOrdersRaw ?? [])
      .filter((o) => Number(o.outstanding_labor) > 0)
      .map((o) => o.outstanding_labor)
  );
  const pendingTxIncome = sumD(
    txs
      .filter((t) => t.currency === "ARS" && t.tx_type === "income" && t.status === "pending")
      .map((t) => t.amount)
  );
  const upcomingExpectedIncome = scheduledExpectedIncome
    .plus(workshopExpectedLabor)
    .plus(pendingTxIncome);

  // Monthly cash flow chart (last 6 months)
  const monthBuckets = new Map<string, { inc: number; exp: number }>();
  for (const t of arsConfirmed) {
    if (t.tx_type !== "income" && t.tx_type !== "expense") continue;
    const mk = monthKeyAr(t.tx_date);
    const cur = monthBuckets.get(mk) ?? { inc: 0, exp: 0 };
    if (t.tx_type === "income") cur.inc += Number(t.amount);
    else cur.exp += Number(t.amount);
    monthBuckets.set(mk, cur);
  }
  const cashflowSeries: MonthlyCashflowPoint[] = [...monthBuckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([mk, val]) => ({
      label: formatMonthLabelAr(mk),
      ingresos: Math.round(val.inc),
      gastos: Math.round(val.exp),
    }));

  // Balance evolution chart (cumulative delta ending at current liquid balance)
  const netFlowByMonth = [...monthBuckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6);
  let running = D(ars.total_liquid);
  const revPoints: BalanceEvolutionPoint[] = [];
  for (let i = netFlowByMonth.length - 1; i >= 0; i--) {
    const [mk, val] = netFlowByMonth[i]!;
    revPoints.unshift({
      label: formatMonthLabelAr(mk),
      saldo: toNumber2(running),
    });
    running = running.minus(D(val.inc)).plus(D(val.exp));
  }

  // Category breakdown (current month expenses)
  const catMap = new Map<string, { name: string; value: number; color: string }>();
  for (const t of arsConfirmed) {
    if (t.tx_type !== "expense" || monthKeyAr(t.tx_date) !== currentMonth) continue;
    const catObj = Array.isArray(t.categories) ? t.categories[0] : t.categories;
    const name = catObj?.name ?? "Sin categoría";
    const color = catObj?.color ?? "#6B7280";
    const prev = catMap.get(name) ?? { name, value: 0, color };
    prev.value += Number(t.amount);
    catMap.set(name, prev);
  }
  const categorySlices: CategorySlice[] = [...catMap.values()].sort((a, b) => b.value - a.value);

  // Savings progress
  const funds = (fundsRaw ?? []) as FundBalance[];
  const fundMap = new Map(funds.map((f) => [f.id, f]));
  const goals = (goalsRaw ?? []).filter((g) => g.currency === "ARS");
  const savingsTargetTotal = sumD(goals.map((g) => g.target_amount));
  const savingsProgressTotal = sumD(
    goals.map((g) => (g.fund_id ? fundMap.get(g.fund_id)?.current_balance ?? 0 : 0))
  );
  const savingsPct = savingsTargetTotal.gt(0)
    ? Math.min(100, Number(savingsProgressTotal.div(savingsTargetTotal).mul(100).toFixed(0)))
    : 0;

  // Alerts
  const alerts: Array<{ title: string; detail: string; href: string; tone: "warning" | "info" | "negative" }> = [];
  if (D(ars.freely_available).lt(0)) {
    alerts.push({
      title: "Disponible negativo",
      detail: "Tus reservas virtuales superan tu saldo líquido real en ARS.",
      href: "/fondos",
      tone: "negative",
    });
  }
  if (pendingProposalsRaw && pendingProposalsRaw.length > 0) {
    alerts.push({
      title: `${pendingProposalsRaw.length} asignación${pendingProposalsRaw.length > 1 ? "es" : ""} pendiente${pendingProposalsRaw.length > 1 ? "s" : ""}`,
      detail: "Revisá y confirmá cómo distribuir tus últimos ingresos.",
      href: "/fondos",
      tone: "info",
    });
  }
  if (pendingWorkshopPaymentsRaw && pendingWorkshopPaymentsRaw.length > 0) {
    alerts.push({
      title: `${pendingWorkshopPaymentsRaw.length} cobro${pendingWorkshopPaymentsRaw.length > 1 ? "s" : ""} del taller sin revisar`,
      detail: "Separá mano de obra de repuestos antes de sumarlo como ingreso.",
      href: "/taller",
      tone: "warning",
    });
  }
  if (upcomingCommitments.gt(D(ars.freely_available)) && upcomingCommitments.gt(0)) {
    alerts.push({
      title: "Compromisos próximos mayores al disponible",
      detail: "En los próximos 30 días vencen compromisos obligatorios que superan tu plata libre.",
      href: "/planificacion",
      tone: "warning",
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inicio"
        subtitle={`Resumen financiero al ${formatDateAr(today)} · Hora Argentina`}
        action={
          <>
            <Link href="/movimientos" className="btn-secondary">
              Registrar movimiento
            </Link>
            <Link href="/taller" className="btn-primary">
              Sincronizar taller
            </Link>
          </>
        }
      />

      {/* Financial Alerts */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((alert) => (
            <Link
              key={alert.title}
              href={alert.href}
              className="surface rounded-md px-4 py-3 flex items-center justify-between gap-3 hover:border-[var(--border-strong)] transition-colors"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle
                  className="w-4 h-4 mt-0.5 shrink-0"
                  style={{
                    color:
                      alert.tone === "negative"
                        ? "#b91c1c"
                        : alert.tone === "warning"
                        ? "#a16207"
                        : "#1d4ed8",
                  }}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--ink-primary)]">{alert.title}</p>
                  <p className="text-xs text-[var(--ink-secondary)]">{alert.detail}</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
            </Link>
          ))}
        </div>
      )}

      {/* Primary KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile
          label="Saldo líquido total"
          value={<MoneyText value={ars.total_liquid} currency="ARS" decimals={0} />}
          sub={D(usd.total_liquid).gt(0) ? `+ US$ ${Number(usd.total_liquid).toLocaleString("es-AR")} en USD` : "Cuentas reales en ARS"}
        />
        <StatTile
          label="Plata disponible"
          value={<MoneyText value={ars.freely_available} currency="ARS" decimals={0} />}
          sub="Líquido menos reservas virtuales"
          tone={D(ars.freely_available).lt(0) ? "negative" : "positive"}
        />
        <StatTile
          label="Dinero reservado"
          value={<MoneyText value={ars.total_reserved} currency="ARS" decimals={0} />}
          sub="En sobres y fondos virtuales"
          tone="warning"
        />
        <StatTile
          label="Ahorro total"
          value={<MoneyText value={ars.total_savings} currency="ARS" decimals={0} />}
          sub={
            D(ars.credit_card_debt).gt(0)
              ? `Deuda tarjeta: $ ${Number(ars.credit_card_debt).toLocaleString("es-AR")}`
              : "Emergencia + ahorro general"
          }
          tone="info"
        />
      </section>

      {/* Cash Flow & Commitments Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface rounded-md p-4">
          <p className="text-xs text-[var(--ink-muted)]">Ingresos del mes</p>
          <p className="text-base font-semibold mt-1 text-[var(--accent-positive)]">
            <MoneyText value={monthlyIncome} currency="ARS" decimals={0} />
          </p>
        </div>
        <div className="surface rounded-md p-4">
          <p className="text-xs text-[var(--ink-muted)]">Gastos del mes</p>
          <p className="text-base font-semibold mt-1 text-[var(--accent-negative)]">
            <MoneyText value={monthlyExpenses} currency="ARS" decimals={0} />
          </p>
        </div>
        <div className="surface rounded-md p-4">
          <p className="text-xs text-[var(--ink-muted)]">Compromisos (30 días)</p>
          <p className="text-base font-semibold mt-1 text-[var(--ink-primary)]">
            <MoneyText value={upcomingCommitments} currency="ARS" decimals={0} />
          </p>
        </div>
        <div className="surface rounded-md p-4">
          <p className="text-xs text-[var(--ink-muted)]">Ingresos esperados</p>
          <p className="text-base font-semibold mt-1 text-[var(--accent-info)]">
            <MoneyText value={upcomingExpectedIncome} currency="ARS" decimals={0} />
          </p>
          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">No incluido en disponible</p>
        </div>
      </section>

      {/* Charts Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface rounded-md p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold">Ingresos vs. gastos</h2>
              <p className="text-xs text-[var(--ink-muted)]">Últimos 6 meses · sin transferencias</p>
            </div>
            <TrendingUp className="w-4 h-4 text-[var(--ink-muted)]" />
          </div>
          <IncomeVsExpenseChart data={cashflowSeries} />
        </div>

        <div className="surface rounded-md p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold">Evolución del saldo líquido</h2>
              <p className="text-xs text-[var(--ink-muted)]">Pesos argentinos (ARS)</p>
            </div>
          </div>
          <BalanceEvolutionChart data={revPoints} />
        </div>
      </section>

      {/* Breakdown, Calendar & Savings Progress */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="surface rounded-md p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold mb-1">Gastos por categoría</h2>
          <p className="text-xs text-[var(--ink-muted)] mb-4">
            {formatMonthLabelAr(currentMonth)}
          </p>
          <CategoryBreakdownChart data={categorySlices} />
        </div>

        <div className="space-y-4">
          {/* Savings Progress */}
          <div className="surface rounded-md p-5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold">Progreso de metas</h2>
              <span className="text-xs tabular-nums text-[var(--ink-secondary)]">
                {savingsPct}%
              </span>
            </div>
            <div className="h-2 bg-[var(--bg-subtle)] rounded overflow-hidden">
              <div
                className="h-full bg-[var(--accent-positive)] transition-all"
                style={{ width: `${savingsPct}%` }}
              />
            </div>
            <p className="text-xs text-[var(--ink-secondary)] mt-2 tabular-nums">
              {savingsTargetTotal.gt(0) ? (
                <>
                  <MoneyText value={savingsProgressTotal} decimals={0} /> de{" "}
                  <MoneyText value={savingsTargetTotal} decimals={0} />
                </>
              ) : (
                <Link href="/fondos" className="underline underline-offset-2">
                  Configurá una meta de ahorro
                </Link>
              )}
            </p>
          </div>

          {/* Upcoming Payment Calendar */}
          <div className="surface rounded-md p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[var(--ink-muted)]" />
                Próximos vencimientos
              </h2>
              <Link href="/planificacion" className="text-xs text-[var(--ink-secondary)] hover:underline">
                Ver todo
              </Link>
            </div>
            {scheduled.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                No tenés vencimientos cargados para los próximos 30 días.
              </p>
            ) : (
              <div className="space-y-2.5">
                {scheduled.slice(0, 5).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="text-[var(--ink-primary)] font-medium truncate">{item.name}</p>
                      <p className="text-[var(--ink-muted)]">{formatShortDateAr(item.next_due_date)}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <MoneyText
                        value={item.amount}
                        currency={item.currency as "ARS" | "USD"}
                        decimals={0}
                        className="font-medium"
                      />
                      {!item.is_mandatory && (
                        <div className="mt-0.5">
                          <StatusBadge>Opcional</StatusBadge>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
