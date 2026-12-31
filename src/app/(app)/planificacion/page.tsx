import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/primitives";
import { PlanificacionClient } from "@/components/planificacion/PlanificacionClient";
import { sumD } from "@/lib/money";
import { monthKeyAr } from "@/lib/dates";
import type { ScheduledItemRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PlanificacionPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: arsSummary }, { data: workshopPayments }, { data: workshopOrders }, { data: scheduledRaw }] =
    await Promise.all([
      supabase
        .from("v_currency_summary")
        .select("total_liquid")
        .eq("user_id", user.id)
        .eq("currency", "ARS")
        .maybeSingle(),
      supabase
        .from("external_workshop_payments")
        .select("payment_date_ar, labor_amount")
        .eq("user_id", user.id)
        .neq("review_status", "ignored"),
      supabase
        .from("external_workshop_orders")
        .select("outstanding_labor")
        .eq("user_id", user.id),
      supabase
        .from("scheduled_items")
        .select("*")
        .eq("user_id", user.id)
        .order("next_due_date", { ascending: true }),
    ]);

  // Group historical workshop labor by month for P25/P50/P75 scenarios
  const byMonth = new Map<string, number>();
  for (const p of workshopPayments ?? []) {
    const mk = monthKeyAr(p.payment_date_ar);
    byMonth.set(mk, (byMonth.get(mk) ?? 0) + Number(p.labor_amount));
  }

  const historicalMonthlyLabor = [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, total]) => ({ monthKey, laborCollected: total.toFixed(2) }));

  const pendingWorkshopLabor = sumD(
    (workshopOrders ?? []).map((o) => o.outstanding_labor)
  ).toFixed(2);

  return (
    <div>
      <PageHeader
        title="Planificación y proyecciones"
        subtitle="Escenarios a 30, 60 y 90 días según tu variabilidad real de ingresos del taller."
      />
      <PlanificacionClient
        startingLiquidBalance={arsSummary?.total_liquid ?? "0.00"}
        historicalMonthlyLabor={historicalMonthlyLabor}
        pendingWorkshopLabor={pendingWorkshopLabor}
        scheduledItems={(scheduledRaw ?? []) as ScheduledItemRow[]}
      />
    </div>
  );
}
