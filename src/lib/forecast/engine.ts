import { D, Decimal, round2, toFixed2, toNumber2 } from "@/lib/money";
import { addDaysIso, addMonthsIso } from "@/lib/dates";

export type ForecastHorizon = 30 | 60 | 90;
export type ForecastScenario = "conservative" | "normal" | "optimistic";

export interface MonthlyLaborStatInput {
  monthKey: string;
  laborCollected: Decimal.Value;
}

export interface ScheduledCashEvent {
  id: string;
  name: string;
  amount: Decimal.Value;
  currency: "ARS" | "USD";
  itemType: "recurring_expense" | "recurring_income" | "scheduled_payment" | "planned_purchase";
  frequency: "once" | "weekly" | "biweekly" | "monthly" | "quarterly" | "yearly";
  nextDueDate: string; // YYYY-MM-DD
  endDate?: string | null;
  isMandatory: boolean;
}

export interface ForecastInput {
  startDate: string; // YYYY-MM-DD (todayAr)
  horizonDays: ForecastHorizon;
  startingLiquidBalance: Decimal.Value;
  currency: "ARS" | "USD";
  historicalMonthlyLabor: MonthlyLaborStatInput[];
  /** Pending workshop labor from finished/active orders (NOT in liquid balance). */
  pendingWorkshopLabor: Decimal.Value;
  scheduledItems: ScheduledCashEvent[];
  includePlannedPurchases?: boolean;
  /** Optional planned savings reserve rate (% of expected income). */
  savingsAllocationPct?: number;
}

export interface LaborDistributionStats {
  monthsCount: number;
  p25: string;
  median: string;
  p75: string;
  average: string;
  min: string;
  max: string;
  /** Coefficient of variation (stddev / mean * 100) showing income irregularity. */
  variabilityPct: string;
}

export interface ForecastPoint {
  date: string;
  day: number;
  conservative: number;
  normal: number;
  optimistic: number;
  committedExpensesCumulative: number;
}

export interface ScenarioSummary {
  scenario: ForecastScenario;
  expectedMonthlyLabor: string;
  expectedTotalIncome: string;
  mandatoryExpenses: string;
  optionalPurchases: string;
  suggestedSavingsReserve: string;
  projectedEndBalance: string;
  lowestBalance: string;
  hasNegativeRisk: boolean;
}

export interface ForecastResult {
  horizonDays: ForecastHorizon;
  startingLiquidBalance: string;
  stats: LaborDistributionStats;
  series: ForecastPoint[];
  scenarios: Record<ForecastScenario, ScenarioSummary>;
}

function percentile(sorted: Decimal[], p: number): Decimal {
  if (sorted.length === 0) return new Decimal(0);
  if (sorted.length === 1) return sorted[0]!;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const weight = new Decimal(idx - lo);
  const loVal = sorted[lo]!;
  const hiVal = sorted[hi]!;
  return round2(loVal.plus(hiVal.minus(loVal).mul(weight)));
}

export function computeLaborDistribution(history: MonthlyLaborStatInput[]): LaborDistributionStats {
  const values = history.map((h) => round2(h.laborCollected)).filter((v) => v.gte(0));
  if (values.length === 0) {
    return {
      monthsCount: 0,
      p25: "0.00",
      median: "0.00",
      p75: "0.00",
      average: "0.00",
      min: "0.00",
      max: "0.00",
      variabilityPct: "0.00",
    };
  }

  const sorted = [...values].sort((a, b) => a.cmp(b));
  const sum = sorted.reduce((acc, v) => acc.plus(v), new Decimal(0));
  const avg = sum.div(sorted.length);
  const variance = sorted
    .reduce((acc, v) => acc.plus(v.minus(avg).pow(2)), new Decimal(0))
    .div(sorted.length);
  const stddev = variance.sqrt();
  const cv = avg.gt(0) ? stddev.div(avg).mul(100) : new Decimal(0);

  return {
    monthsCount: sorted.length,
    p25: toFixed2(percentile(sorted, 0.25)),
    median: toFixed2(percentile(sorted, 0.5)),
    p75: toFixed2(percentile(sorted, 0.75)),
    average: toFixed2(avg),
    min: toFixed2(sorted[0]!),
    max: toFixed2(sorted[sorted.length - 1]!),
    variabilityPct: toFixed2(cv),
  };
}

function expandOccurrences(item: ScheduledCashEvent, startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  let cursor = item.nextDueDate;
  let guard = 0;

  while (cursor <= endDate && guard < 200) {
    guard++;
    if (item.endDate && cursor > item.endDate) break;
    if (cursor >= startDate) {
      dates.push(cursor);
    }
    if (item.frequency === "once") break;
    if (item.frequency === "weekly") cursor = addDaysIso(cursor, 7);
    else if (item.frequency === "biweekly") cursor = addDaysIso(cursor, 14);
    else if (item.frequency === "monthly") cursor = addMonthsIso(cursor, 1);
    else if (item.frequency === "quarterly") cursor = addMonthsIso(cursor, 3);
    else if (item.frequency === "yearly") cursor = addMonthsIso(cursor, 12);
    else break;
  }
  return dates;
}

/**
 * Generates 30/60/90-day projections using P25/Median/P75 of historical workshop labor.
 * Never mixes expected income into the starting liquid balance.
 */
export function computeCashForecast(input: ForecastInput): ForecastResult {
  const start = round2(input.startingLiquidBalance);
  const stats = computeLaborDistribution(input.historicalMonthlyLabor);
  const endDate = addDaysIso(input.startDate, input.horizonDays);
  const includeOptional = input.includePlannedPurchases ?? false;
  const savingsPct = D(input.savingsAllocationPct ?? 0);

  const pendingLabor = Decimal.max(0, round2(input.pendingWorkshopLabor));

  const monthlyByScenario: Record<ForecastScenario, Decimal> = {
    conservative: D(stats.p25),
    normal: D(stats.median),
    optimistic: D(stats.p75),
  };

  // Pending receivables are conservatively weighted: 0% conservative, 50% normal, 100% optimistic
  const pendingWeight: Record<ForecastScenario, Decimal> = {
    conservative: new Decimal(0),
    normal: new Decimal("0.5"),
    optimistic: new Decimal(1),
  };

  const expenseByDate = new Map<string, Decimal>();
  const optionalByDate = new Map<string, Decimal>();
  const incomeByDate = new Map<string, Decimal>();

  let totalMandatory = new Decimal(0);
  let totalOptional = new Decimal(0);
  let totalScheduledIncome = new Decimal(0);

  for (const item of input.scheduledItems) {
    if (item.currency !== input.currency) continue;
    const amt = round2(item.amount);
    const dates = expandOccurrences(item, input.startDate, endDate);
    for (const d of dates) {
      if (item.itemType === "recurring_income") {
        incomeByDate.set(d, (incomeByDate.get(d) ?? new Decimal(0)).plus(amt));
        totalScheduledIncome = totalScheduledIncome.plus(amt);
      } else if (item.itemType === "planned_purchase" || !item.isMandatory) {
        if (includeOptional) {
          optionalByDate.set(d, (optionalByDate.get(d) ?? new Decimal(0)).plus(amt));
        }
        totalOptional = totalOptional.plus(amt);
      } else {
        expenseByDate.set(d, (expenseByDate.get(d) ?? new Decimal(0)).plus(amt));
        totalMandatory = totalMandatory.plus(amt);
      }
    }
  }

  const dailyIncome = (sc: ForecastScenario) => monthlyByScenario[sc].div(30);

  let balCons = start;
  let balNorm = start;
  let balOpt = start;
  let minCons = start;
  let minNorm = start;
  let minOpt = start;
  let cumExpenses = new Decimal(0);

  const series: ForecastPoint[] = [];
  const stepDays = input.horizonDays === 30 ? 3 : input.horizonDays === 60 ? 5 : 6;

  for (let day = 0; day <= input.horizonDays; day++) {
    const date = addDaysIso(input.startDate, day);
    if (day > 0) {
      const mand = expenseByDate.get(date) ?? new Decimal(0);
      const opt = optionalByDate.get(date) ?? new Decimal(0);
      const schedInc = incomeByDate.get(date) ?? new Decimal(0);
      const pendingSlice = day === 15 ? pendingLabor : new Decimal(0);

      cumExpenses = cumExpenses.plus(mand).plus(opt);

      balCons = balCons.plus(dailyIncome("conservative")).plus(schedInc).plus(pendingSlice.mul(pendingWeight.conservative)).minus(mand).minus(opt);
      balNorm = balNorm.plus(dailyIncome("normal")).plus(schedInc).plus(pendingSlice.mul(pendingWeight.normal)).minus(mand).minus(opt);
      balOpt = balOpt.plus(dailyIncome("optimistic")).plus(schedInc).plus(pendingSlice.mul(pendingWeight.optimistic)).minus(mand).minus(opt);

      if (balCons.lt(minCons)) minCons = balCons;
      if (balNorm.lt(minNorm)) minNorm = balNorm;
      if (balOpt.lt(minOpt)) minOpt = balOpt;
    }

    if (day === 0 || day === input.horizonDays || day % stepDays === 0) {
      series.push({
        date,
        day,
        conservative: toNumber2(balCons),
        normal: toNumber2(balNorm),
        optimistic: toNumber2(balOpt),
        committedExpensesCumulative: toNumber2(cumExpenses),
      });
    }
  }

  const makeSummary = (
    scenario: ForecastScenario,
    endBal: Decimal,
    lowBal: Decimal
  ): ScenarioSummary => {
    const projectedLabor = monthlyByScenario[scenario].mul(input.horizonDays).div(30);
    const totalExpectedInc = round2(
      projectedLabor.plus(totalScheduledIncome).plus(pendingLabor.mul(pendingWeight[scenario]))
    );
    const reserve = round2(totalExpectedInc.mul(savingsPct).div(100));
    return {
      scenario,
      expectedMonthlyLabor: toFixed2(monthlyByScenario[scenario]),
      expectedTotalIncome: toFixed2(totalExpectedInc),
      mandatoryExpenses: toFixed2(totalMandatory),
      optionalPurchases: toFixed2(includeOptional ? totalOptional : 0),
      suggestedSavingsReserve: toFixed2(reserve),
      projectedEndBalance: toFixed2(endBal),
      lowestBalance: toFixed2(lowBal),
      hasNegativeRisk: lowBal.lt(0),
    };
  };

  return {
    horizonDays: input.horizonDays,
    startingLiquidBalance: toFixed2(start),
    stats,
    series,
    scenarios: {
      conservative: makeSummary("conservative", balCons, minCons),
      normal: makeSummary("normal", balNorm, minNorm),
      optimistic: makeSummary("optimistic", balOpt, minOpt),
    },
  };
}
