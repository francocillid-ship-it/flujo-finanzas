import { createClient } from "@/lib/supabase/server";
import { getWorkshopConfig } from "@/lib/workshop/client";
import { sumD } from "@/lib/money";
import { PageHeader } from "@/components/ui/primitives";
import { TallerClient } from "@/components/taller/TallerClient";
import type {
  AccountBalance,
  WorkshopExpenseRow,
  WorkshopOrderRow,
  WorkshopPaymentRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TallerPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const isConfigured = getWorkshopConfig() !== null;

  const [{ data: accountsRaw }, { data: ordersRaw }, { data: paymentsRaw }, { data: expensesRaw }, { data: lastRun }] =
    await Promise.all([
      supabase
        .from("v_account_balances")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_archived", false)
        .eq("currency", "ARS")
        .neq("account_type", "credit_card")
        .order("sort_order", { ascending: true }),
      supabase
        .from("external_workshop_orders")
        .select("*")
        .eq("user_id", user.id)
        .order("entry_date", { ascending: false })
        .limit(200),
      supabase
        .from("external_workshop_payments")
        .select("*, external_workshop_orders(client_label, vehicle_label, description, labor_billed, parts_workshop_billed, billable_total)")
        .eq("user_id", user.id)
        .order("payment_date", { ascending: false })
        .limit(200),
      supabase
        .from("external_workshop_expenses")
        .select("*")
        .eq("user_id", user.id)
        .order("expense_date_ar", { ascending: false })
        .limit(100),
      supabase
        .from("sync_runs")
        .select("*")
        .eq("user_id", user.id)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  const orders = (ordersRaw ?? []) as WorkshopOrderRow[];
  const payments = (paymentsRaw ?? []) as WorkshopPaymentRow[];
  const expenses = (expensesRaw ?? []) as WorkshopExpenseRow[];

  const activePayments = payments.filter((p) => p.review_status !== "ignored");
  const laborCollected = sumD(activePayments.map((p) => p.labor_amount));
  const workshopExpenses = sumD(expenses.map((g) => g.amount));

  const totals = {
    invoiced: sumD(orders.map((o) => o.billable_total)).toFixed(2),
    laborBilled: sumD(orders.map((o) => o.labor_billed)).toFixed(2),
    partsWorkshop: sumD(orders.map((o) => o.parts_workshop_billed)).toFixed(2),
    partsDirect: sumD(orders.map((o) => o.parts_client_direct)).toFixed(2),
    collectedTotal: sumD(activePayments.map((p) => p.amount)).toFixed(2),
    laborCollected: laborCollected.toFixed(2),
    workshopExpenses: workshopExpenses.toFixed(2),
    netLabor: laborCollected.minus(workshopExpenses).toFixed(2),
    outstandingLabor: sumD(orders.map((o) => o.outstanding_labor)).toFixed(2),
  };

  return (
    <div>
      <PageHeader
        title="Taller mecánico"
        subtitle="Integración de solo lectura con separación real entre mano de obra, repuestos y gastos operativos."
      />
      <TallerClient
        isConfigured={isConfigured}
        accounts={(accountsRaw ?? []) as AccountBalance[]}
        totals={totals}
        orders={orders}
        payments={payments}
        expenses={expenses}
        lastRun={(lastRun as never) ?? null}
      />
    </div>
  );
}
