import type { SupabaseClient } from "@supabase/supabase-js";
import { addDaysIso, todayAr } from "@/lib/dates";
import { sumD } from "@/lib/money";
import {
  computeAllocationProposal,
  type AllocationRuleInput,
  type FundSnapshot,
} from "@/lib/allocation/engine";
import type { Currency } from "@/lib/types";

/**
 * Generates and stores a pending allocation proposal for a confirmed income transaction
 * based on active allocation rules, current fund balances, and 30d mandatory commitments.
 */
export async function createProposalForIncome(params: {
  supabase: SupabaseClient;
  userId: string;
  transactionId: string;
  amount: string;
  currency: Currency;
}): Promise<string | null> {
  const { supabase, userId, transactionId, amount, currency } = params;

  const [{ data: rulesRaw }, { data: fundsRaw }, { data: scheduledRaw }] =
    await Promise.all([
      supabase
        .from("allocation_rules")
        .select("*, funds(name)")
        .eq("user_id", userId)
        .eq("currency", currency)
        .eq("is_active", true)
        .order("priority", { ascending: true }),
      supabase
        .from("v_fund_balances")
        .select("id, name, currency, current_balance, target_amount, max_cap_amount, fund_type")
        .eq("user_id", userId)
        .eq("currency", currency)
        .eq("is_archived", false),
      supabase
        .from("scheduled_items")
        .select("amount, next_due_date, item_type, is_mandatory")
        .eq("user_id", userId)
        .eq("currency", currency)
        .eq("is_active", true)
        .eq("status", "active")
        .eq("is_mandatory", true)
        .in("item_type", ["recurring_expense", "scheduled_payment"])
        .lte("next_due_date", addDaysIso(todayAr(), 30)),
    ]);

  if (!rulesRaw || rulesRaw.length === 0 || !fundsRaw || fundsRaw.length === 0) {
    return null;
  }

  const rules: AllocationRuleInput[] = rulesRaw.map((r) => {
    const fundRef = Array.isArray(r.funds) ? r.funds[0] : r.funds;
    return {
      id: r.id,
      name: r.name,
      fund_id: r.fund_id,
      fund_name: fundRef?.name ?? "Fondo",
      currency: r.currency,
      rule_type: r.rule_type,
      value: r.value,
      percentage_base: r.percentage_base,
      priority: r.priority,
      condition_config: r.condition_config,
      is_active: r.is_active,
    };
  });

  const funds: FundSnapshot[] = fundsRaw.map((f) => ({
    id: f.id,
    name: f.name,
    currency: f.currency,
    current_balance: f.current_balance,
    target_amount: f.target_amount,
    max_cap_amount: f.max_cap_amount,
    fund_type: f.fund_type,
  }));

  const upcoming30d = sumD((scheduledRaw ?? []).map((s) => s.amount));

  const proposal = computeAllocationProposal({
    incomeAmount: amount,
    currency,
    rules,
    funds,
    upcomingCommitments30d: upcoming30d,
  });

  if (proposal.items.length === 0) {
    return null;
  }

  const { data: inserted, error } = await supabase
    .from("allocation_proposals")
    .upsert(
      {
        user_id: userId,
        transaction_id: transactionId,
        currency,
        income_amount: proposal.income_amount,
        allocated_total: proposal.allocated_total,
        unallocated_remainder: proposal.unallocated_remainder,
        status: "pending",
      },
      { onConflict: "transaction_id" }
    )
    .select("id")
    .single();

  if (error || !inserted) return null;

  await supabase.from("allocation_proposal_items").delete().eq("proposal_id", inserted.id);

  await supabase.from("allocation_proposal_items").insert(
    proposal.items.map((item) => ({
      user_id: userId,
      proposal_id: inserted.id,
      rule_id: item.rule_id,
      fund_id: item.fund_id,
      suggested_amount: item.suggested_amount,
      reason: item.reason,
    }))
  );

  return inserted.id as string;
}
