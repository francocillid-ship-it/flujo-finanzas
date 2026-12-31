import { D, Decimal, percentOf, round2, toFixed2 } from "@/lib/money";

export type AllocationRuleType = "percentage" | "fixed" | "priority" | "conditional";

export interface AllocationRuleInput {
  id: string;
  name: string;
  fund_id: string;
  fund_name: string;
  currency: "ARS" | "USD";
  rule_type: AllocationRuleType;
  value: Decimal.Value;
  percentage_base: "gross" | "remaining";
  priority: number;
  condition_config?: {
    cover_upcoming_commitments?: boolean;
    respect_fund_target?: boolean;
    min_income_amount?: number;
    stop_when_fund_reaches?: number;
  } | null;
  is_active: boolean;
}

export interface FundSnapshot {
  id: string;
  name: string;
  currency: "ARS" | "USD";
  current_balance: Decimal.Value;
  target_amount: Decimal.Value | null;
  max_cap_amount: Decimal.Value | null;
  fund_type: string;
}

export interface AllocationContext {
  incomeAmount: Decimal.Value;
  currency: "ARS" | "USD";
  rules: AllocationRuleInput[];
  funds: FundSnapshot[];
  /** Mandatory upcoming expenses/commitments in the next 30 days (same currency). */
  upcomingCommitments30d: Decimal.Value;
}

export interface SuggestedAllocationItem {
  rule_id: string | null;
  fund_id: string;
  fund_name: string;
  suggested_amount: string;
  reason: string;
}

export interface AllocationProposalResult {
  income_amount: string;
  allocated_total: string;
  unallocated_remainder: string;
  items: SuggestedAllocationItem[];
}

/**
 * Computes a decimal-safe suggested allocation across virtual funds.
 * Important accounting invariant: allocating money NEVER creates an expense.
 * Total allocated is always <= income_amount.
 */
export function computeAllocationProposal(ctx: AllocationContext): AllocationProposalResult {
  const income = round2(ctx.incomeAmount);
  if (income.lte(0)) {
    return {
      income_amount: toFixed2(income),
      allocated_total: "0.00",
      unallocated_remainder: toFixed2(income),
      items: [],
    };
  }

  const fundMap = new Map<string, { snap: FundSnapshot; balance: Decimal }>();
  for (const f of ctx.funds) {
    fundMap.set(f.id, { snap: f, balance: round2(f.current_balance) });
  }

  const activeRules = ctx.rules
    .filter((r) => r.is_active && r.currency === ctx.currency)
    .sort((a, b) => a.priority - b.priority);

  let remaining = income;
  let commitmentsShortfallLeft = Decimal.max(
    0,
    round2(ctx.upcomingCommitments30d).minus(
      ctx.funds
        .filter((f) => f.currency === ctx.currency && f.fund_type === "commitments")
        .reduce((acc, f) => acc.plus(Decimal.max(0, D(f.current_balance))), new Decimal(0))
    )
  );

  const items: SuggestedAllocationItem[] = [];

  for (const rule of activeRules) {
    if (remaining.lte(0)) break;

    const fundEntry = fundMap.get(rule.fund_id);
    if (!fundEntry) continue;

    const cfg = rule.condition_config ?? {};
    if (cfg.min_income_amount && income.lt(D(cfg.min_income_amount))) {
      continue;
    }

    let rawAmount = new Decimal(0);
    let reason = rule.name;

    if (rule.rule_type === "fixed") {
      rawAmount = round2(rule.value);
      reason = `${rule.name} (monto fijo)`;
    } else if (rule.rule_type === "percentage") {
      const base = rule.percentage_base === "remaining" ? remaining : income;
      rawAmount = percentOf(base, rule.value);
      reason = `${rule.name} (${D(rule.value).toString()}% de ${rule.percentage_base === "remaining" ? "remanente" : "ingreso"})`;
    } else if (rule.rule_type === "priority") {
      if (cfg.cover_upcoming_commitments && commitmentsShortfallLeft.gt(0)) {
        rawAmount = commitmentsShortfallLeft;
        reason = `${rule.name} (cubrir compromisos próximos 30 días)`;
      } else if (fundEntry.snap.target_amount !== null) {
        const gap = Decimal.max(0, round2(fundEntry.snap.target_amount).minus(fundEntry.balance));
        rawAmount = gap;
        reason = `${rule.name} (completar meta del fondo)`;
      } else {
        rawAmount = percentOf(remaining, rule.value);
        reason = `${rule.name} (prioridad ${D(rule.value).toString()}%)`;
      }
    } else if (rule.rule_type === "conditional") {
      if (cfg.cover_upcoming_commitments) {
        if (commitmentsShortfallLeft.lte(0)) continue;
        rawAmount = rule.value && D(rule.value).gt(0)
          ? Decimal.min(commitmentsShortfallLeft, percentOf(income, rule.value))
          : commitmentsShortfallLeft;
        reason = `${rule.name} (faltante para compromisos)`;
      } else if (fundEntry.snap.target_amount !== null) {
        const gap = Decimal.max(0, round2(fundEntry.snap.target_amount).minus(fundEntry.balance));
        if (gap.lte(0)) continue;
        rawAmount = Decimal.min(gap, percentOf(income, rule.value));
        reason = `${rule.name} (hasta alcanzar meta)`;
      } else {
        continue;
      }
    }

    // Apply optional stop_when_fund_reaches or fund max_cap_amount / target_amount
    const capCandidate = cfg.stop_when_fund_reaches ?? fundEntry.snap.max_cap_amount;
    if (capCandidate !== null && capCandidate !== undefined) {
      const room = Decimal.max(0, round2(capCandidate).minus(fundEntry.balance));
      rawAmount = Decimal.min(rawAmount, room);
    } else if (cfg.respect_fund_target && fundEntry.snap.target_amount !== null) {
      const room = Decimal.max(0, round2(fundEntry.snap.target_amount).minus(fundEntry.balance));
      rawAmount = Decimal.min(rawAmount, room);
    }

    const allocated = round2(Decimal.min(Decimal.max(0, rawAmount), remaining));
    if (allocated.lte(0)) continue;

    remaining = round2(remaining.minus(allocated));
    fundEntry.balance = fundEntry.balance.plus(allocated);
    if (fundEntry.snap.fund_type === "commitments") {
      commitmentsShortfallLeft = Decimal.max(0, commitmentsShortfallLeft.minus(allocated));
    }

    items.push({
      rule_id: rule.id,
      fund_id: rule.fund_id,
      fund_name: rule.fund_name,
      suggested_amount: toFixed2(allocated),
      reason,
    });
  }

  const allocatedTotal = round2(income.minus(remaining));

  return {
    income_amount: toFixed2(income),
    allocated_total: toFixed2(allocatedTotal),
    unallocated_remainder: toFixed2(remaining),
    items,
  };
}
