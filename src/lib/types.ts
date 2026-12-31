export type Currency = "ARS" | "USD";

export type AccountType =
  | "cash"
  | "mercadopago"
  | "bank"
  | "savings"
  | "usd"
  | "credit_card"
  | "custom";

export type FundType =
  | "emergency"
  | "savings"
  | "commitments"
  | "planned_purchase"
  | "personal"
  | "custom";

export type TransactionType =
  | "income"
  | "expense"
  | "transfer_out"
  | "transfer_in"
  | "adjustment";

export type TransactionStatus = "confirmed" | "pending" | "planned";

export type ScheduledItemType =
  | "recurring_expense"
  | "recurring_income"
  | "scheduled_payment"
  | "planned_purchase";

export type Frequency =
  | "once"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "quarterly"
  | "yearly";

export interface AccountBalance {
  id: string;
  user_id: string;
  name: string;
  account_type: AccountType;
  currency: Currency;
  initial_balance: string;
  is_liquid: boolean;
  institution: string | null;
  last_four: string | null;
  color: string;
  is_archived: boolean;
  sort_order: number;
  current_balance: string;
  pending_delta: string;
}

export interface FundBalance {
  id: string;
  user_id: string;
  name: string;
  fund_type: FundType;
  currency: Currency;
  target_amount: string | null;
  max_cap_amount: string | null;
  is_savings: boolean;
  color: string;
  is_archived: boolean;
  sort_order: number;
  current_balance: string;
}

export interface CurrencySummary {
  user_id: string;
  currency: Currency;
  total_liquid: string;
  total_reserved: string;
  freely_available: string;
  total_savings: string;
  credit_card_debt: string;
  net_liquid_position: string;
}

export interface CategoryRow {
  id: string;
  name: string;
  kind: "income" | "expense" | "both";
  icon: string | null;
  color: string;
  is_system: boolean;
  is_archived: boolean;
}

export interface TransactionRow {
  id: string;
  account_id: string;
  category_id: string | null;
  tx_type: TransactionType;
  currency: Currency;
  amount: string;
  signed_amount: string;
  tx_date: string;
  due_date: string | null;
  status: TransactionStatus;
  description: string;
  notes: string | null;
  income_source: string | null;
  transfer_group_id: string | null;
  installment_plan_id: string | null;
  installment_number: number | null;
  credit_card_statement_id: string | null;
  external_workshop_payment_id: string | null;
  external_reference: string | null;
  created_at: string;
  accounts?: { name: string; account_type: AccountType } | null;
  categories?: { name: string; color: string } | null;
}

export interface ScheduledItemRow {
  id: string;
  item_type: ScheduledItemType;
  name: string;
  amount: string;
  currency: Currency;
  account_id: string | null;
  category_id: string | null;
  fund_id: string | null;
  frequency: Frequency;
  next_due_date: string;
  end_date: string | null;
  is_mandatory: boolean;
  is_active: boolean;
  status: "active" | "paid" | "skipped" | "cancelled";
  notes: string | null;
}

export interface WorkshopOrderRow {
  id: string;
  external_work_order_id: string;
  client_label: string | null;
  vehicle_label: string | null;
  description: string;
  status: string;
  entry_date: string | null;
  scheduled_date: string | null;
  exit_date: string | null;
  costo_estimado: string;
  labor_billed: string;
  parts_workshop_billed: string;
  parts_client_direct: string;
  billable_total: string;
  total_paid: string;
  labor_collected_est: string;
  outstanding_total: string;
  outstanding_labor: string;
  has_anomaly: boolean;
  anomaly_note: string | null;
}

export interface WorkshopPaymentRow {
  id: string;
  order_id: string | null;
  external_payment_id: string;
  external_work_order_id: string;
  currency: Currency;
  amount: string;
  raw_payment_type: string | null;
  attribution_strategy: "direct_labor" | "parts_first" | "pro_rata" | "manual";
  labor_amount: string;
  parts_amount: string;
  payment_date: string;
  payment_date_ar: string;
  review_status: "pending_review" | "confirmed" | "ignored";
  linked_transaction_id: string | null;
  external_workshop_orders?: {
    client_label: string | null;
    vehicle_label: string | null;
    description: string;
    labor_billed: string;
    parts_workshop_billed: string;
    billable_total: string;
  } | null;
}

export interface WorkshopExpenseRow {
  id: string;
  external_expense_id: string;
  expense_date_ar: string;
  description: string;
  amount: string;
  currency: Currency;
  category: string;
  is_fixed: boolean;
}
