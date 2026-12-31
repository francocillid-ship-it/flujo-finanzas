import { createClient } from "@/lib/supabase/server";
import { computeLaborDistribution } from "@/lib/forecast/engine";
import { formatMonthLabelAr, monthKeyAr } from "@/lib/dates";
import { D, sumD } from "@/lib/money";
import { MoneyText, PageHeader, StatTile } from "@/components/ui/primitives";
import type { CurrencySummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ReportesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: summariesRaw }, { data: fxRaw }, { data: txRaw }, { data: wpRaw }] =
    await Promise.all([
      supabase.from("v_currency_summary").select("*").eq("user_id", user.id),
      supabase
        .from("exchange_rates")
        .select("rate, rate_type, effective_date")
        .eq("user_id", user.id)
        .order("effective_date", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("transactions")
        .select("tx_type, amount, currency, tx_date, status")
        .eq("user_id", user.id)
        .eq("status", "confirmed")
        .in("tx_type", ["income", "expense"]),
      supabase
        .from("external_workshop_payments")
        .select("payment_date_ar, amount, labor_amount, parts_amount, review_status")
        .eq("user_id", user.id)
        .neq("review_status", "ignored"),
    ]);

  const summaries = (summariesRaw ?? []) as CurrencySummary[];
  const ars = summaries.find((s) => s.currency === "ARS");
  const usd = summaries.find((s) => s.currency === "USD");
  const fxRate = fxRaw ? D(fxRaw.rate) : null;
  const usdInArs = fxRate && usd ? D(usd.total_liquid).mul(fxRate) : null;

  // Workshop labor monthly stats
  const wpByMonth = new Map<string, { gross: number; labor: number; parts: number; count: number }>();
  for (const p of wpRaw ?? []) {
    const mk = monthKeyAr(p.payment_date_ar);
    const cur = wpByMonth.get(mk) ?? { gross: 0, labor: 0, parts: 0, count: 0 };
    cur.gross += Number(p.amount);
    cur.labor += Number(p.labor_amount);
    cur.parts += Number(p.parts_amount);
    cur.count += 1;
    wpByMonth.set(mk, cur);
  }
  const wpMonths = [...wpByMonth.entries()].sort(([a], [b]) => b.localeCompare(a));
  const laborStats = computeLaborDistribution(
    wpMonths.map(([monthKey, v]) => ({ monthKey, laborCollected: v.labor.toFixed(2) }))
  );

  // Personal ledger monthly summary
  const txByMonth = new Map<string, { income: number; expense: number }>();
  for (const t of txRaw ?? []) {
    if (t.currency !== "ARS") continue;
    const mk = monthKeyAr(t.tx_date);
    const cur = txByMonth.get(mk) ?? { income: 0, expense: 0 };
    if (t.tx_type === "income") cur.income += Number(t.amount);
    else cur.expense += Number(t.amount);
    txByMonth.set(mk, cur);
  }
  const totalIncArs = sumD((txRaw ?? []).filter((t) => t.currency === "ARS" && t.tx_type === "income").map((t) => t.amount));
  const totalExpArs = sumD((txRaw ?? []).filter((t) => t.currency === "ARS" && t.tx_type === "expense").map((t) => t.amount));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reportes y análisis"
        subtitle="Indicadores de variabilidad de ingresos, liquidez multimoneda y desempeño mensual."
      />

      {/* Patrimonial & FX strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile
          label="Liquidez ARS"
          value={<MoneyText value={ars?.total_liquid ?? "0"} decimals={0} />}
        />
        <StatTile
          label="Liquidez USD"
          value={<MoneyText value={usd?.total_liquid ?? "0"} currency="USD" />}
          sub={
            usdInArs && fxRate
              ? `≈ $ ${Number(usdInArs.toFixed(0)).toLocaleString("es-AR")} (TC ${Number(fxRate.toFixed(0))})`
              : "Cargá un tipo de cambio en Ajustes"
          }
          tone="info"
        />
        <StatTile
          label="Ingresos personales acum."
          value={<MoneyText value={totalIncArs} decimals={0} />}
          tone="positive"
        />
        <StatTile
          label="Gastos personales acum."
          value={<MoneyText value={totalExpArs} decimals={0} />}
          tone="negative"
        />
      </section>

      {/* Workshop Irregularity Stats */}
      <section className="surface rounded-md p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold">Variabilidad de ingresos del taller (Mano de obra)</h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Calculado sobre {laborStats.monthsCount} meses con cobros registrados (sin repuestos).
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="surface-subtle rounded p-3">
            <p className="text-[var(--ink-muted)]">Mínimo mensual</p>
            <p className="text-sm font-semibold mt-1"><MoneyText value={laborStats.min} decimals={0} /></p>
          </div>
          <div className="surface-subtle rounded p-3">
            <p className="text-[var(--ink-muted)]">Percentil 25 (Conservador)</p>
            <p className="text-sm font-semibold mt-1 text-[var(--accent-warning)]"><MoneyText value={laborStats.p25} decimals={0} /></p>
          </div>
          <div className="surface-subtle rounded p-3">
            <p className="text-[var(--ink-muted)]">Mediana (Normal)</p>
            <p className="text-sm font-semibold mt-1"><MoneyText value={laborStats.median} decimals={0} /></p>
          </div>
          <div className="surface-subtle rounded p-3">
            <p className="text-[var(--ink-muted)]">Percentil 75 (Optimista)</p>
            <p className="text-sm font-semibold mt-1 text-[var(--accent-positive)]"><MoneyText value={laborStats.p75} decimals={0} /></p>
          </div>
          <div className="surface-subtle rounded p-3">
            <p className="text-[var(--ink-muted)]">Coeficiente de variación</p>
            <p className="text-sm font-semibold mt-1 tabular-nums">{laborStats.variabilityPct}%</p>
          </div>
        </div>
      </section>

      {/* Monthly Workshop Table */}
      <section className="surface rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-hairline)]">
          <h2 className="text-sm font-semibold">Detalle mensual del taller (Bruto vs. Repuestos vs. Mano de obra)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 text-left text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2.5 px-4 font-medium">Mes</th>
                <th className="py-2.5 px-4 font-medium text-right">Cobros</th>
                <th className="py-2.5 px-4 font-medium text-right">Cobrado total</th>
                <th className="py-2.5 px-4 font-medium text-right">Repuestos</th>
                <th className="py-2.5 px-4 font-medium text-right">Mano de obra</th>
                <th className="py-2.5 px-4 font-medium text-right">% MO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {wpMonths.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[var(--ink-muted)]">
                    Sincronizá el taller para ver el historial mensual real.
                  </td>
                </tr>
              ) : (
                wpMonths.map(([mk, v]) => {
                  const pctMo = v.gross > 0 ? Math.round((v.labor / v.gross) * 100) : 0;
                  return (
                    <tr key={mk}>
                      <td className="py-2.5 px-4 font-medium">{formatMonthLabelAr(mk)}</td>
                      <td className="py-2.5 px-4 text-right text-xs tabular-nums text-[var(--ink-secondary)]">{v.count}</td>
                      <td className="py-2.5 px-4 text-right text-xs"><MoneyText value={v.gross} decimals={0} /></td>
                      <td className="py-2.5 px-4 text-right text-xs text-[var(--ink-secondary)]"><MoneyText value={v.parts} decimals={0} /></td>
                      <td className="py-2.5 px-4 text-right text-xs font-semibold text-[var(--accent-positive)]"><MoneyText value={v.labor} decimals={0} /></td>
                      <td className="py-2.5 px-4 text-right text-xs tabular-nums text-[var(--ink-muted)]">{pctMo}%</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Personal Monthly Balance Table */}
      <section className="surface rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-hairline)]">
          <h2 className="text-sm font-semibold">Resultado personal mensual (ARS)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 text-left text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2.5 px-4 font-medium">Mes</th>
                <th className="py-2.5 px-4 font-medium text-right">Ingresos</th>
                <th className="py-2.5 px-4 font-medium text-right">Gastos</th>
                <th className="py-2.5 px-4 font-medium text-right">Resultado neto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {[...txByMonth.entries()]
                .sort(([a], [b]) => b.localeCompare(a))
                .map(([mk, v]) => {
                  const net = v.income - v.expense;
                  return (
                    <tr key={mk}>
                      <td className="py-2.5 px-4 font-medium">{formatMonthLabelAr(mk)}</td>
                      <td className="py-2.5 px-4 text-right text-xs text-[var(--accent-positive)]"><MoneyText value={v.income} decimals={0} /></td>
                      <td className="py-2.5 px-4 text-right text-xs text-[var(--accent-negative)]"><MoneyText value={v.expense} decimals={0} /></td>
                      <td className={`py-2.5 px-4 text-right text-xs font-semibold ${net < 0 ? "text-[var(--accent-negative)]" : "text-[var(--ink-primary)]"}`}>
                        <MoneyText value={net} decimals={0} showSign />
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
