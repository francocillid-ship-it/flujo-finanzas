import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/primitives";
import { FondosClient } from "@/components/fondos/FondosClient";
import type { CurrencySummary, FundBalance } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function FondosPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: summaryRaw }, { data: fundsRaw }, { data: rulesRaw }, { data: propRaw }, { data: goalsRaw }] =
    await Promise.all([
      supabase
        .from("v_currency_summary")
        .select("*")
        .eq("user_id", user.id)
        .eq("currency", "ARS")
        .maybeSingle(),
      supabase
        .from("v_fund_balances")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_archived", false)
        .order("sort_order", { ascending: true }),
      supabase
        .from("allocation_rules")
        .select("*, funds(name)")
        .eq("user_id", user.id)
        .order("priority", { ascending: true }),
      supabase
        .from("allocation_proposals")
        .select(
          "id, currency, income_amount, allocated_total, unallocated_remainder, status, created_at, transactions(description, tx_date), allocation_proposal_items(id, fund_id, suggested_amount, reason, funds(name))"
        )
        .eq("user_id", user.id)
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
      supabase
        .from("financial_goals")
        .select("id, fund_id, name, currency, target_amount, target_date, priority")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("priority", { ascending: true }),
    ]);

  return (
    <div>
      <PageHeader
        title="Fondos, metas y asignación automática"
        subtitle="Separación estricta entre tu plata real y tus sobres virtuales. Reservar dinero no es gastar."
      />
      <FondosClient
        arsSummary={(summaryRaw as CurrencySummary) ?? null}
        funds={(fundsRaw ?? []) as FundBalance[]}
        rules={(rulesRaw ?? []) as never[]}
        proposals={(propRaw ?? []) as never[]}
        goals={(goalsRaw ?? []) as never[]}
      />
    </div>
  );
}
