import type {
  AccountType,
  Frequency,
  FundType,
  ScheduledItemType,
  TransactionStatus,
  TransactionType,
} from "@/lib/types";

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: "Efectivo",
  mercadopago: "Mercado Pago",
  bank: "Cuenta bancaria",
  savings: "Caja de ahorro",
  usd: "Cuenta en USD",
  credit_card: "Tarjeta de crédito",
  custom: "Otra cuenta",
};

export const FUND_TYPE_LABELS: Record<FundType, string> = {
  emergency: "Reserva de emergencia",
  savings: "Ahorro general",
  commitments: "Compromisos fijos",
  planned_purchase: "Compra futura",
  personal: "Gasto personal",
  custom: "Fondo personalizado",
};

export const TX_TYPE_LABELS: Record<TransactionType, string> = {
  income: "Ingreso",
  expense: "Gasto",
  transfer_out: "Transferencia enviada",
  transfer_in: "Transferencia recibida",
  adjustment: "Ajuste",
};

export const TX_STATUS_LABELS: Record<TransactionStatus, string> = {
  confirmed: "Confirmado",
  pending: "Pendiente",
  planned: "Proyectado",
};

export const INCOME_SOURCE_LABELS: Record<string, string> = {
  workshop_labor: "Mano de obra taller",
  freelance: "Trabajo particular",
  personal: "Otro ingreso personal",
  other: "Otro",
};

export const SCHEDULED_TYPE_LABELS: Record<ScheduledItemType, string> = {
  recurring_expense: "Gasto recurrente",
  recurring_income: "Ingreso recurrente",
  scheduled_payment: "Pago programado",
  planned_purchase: "Compra futura (opcional)",
};

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  once: "Única vez",
  weekly: "Semanal",
  biweekly: "Quincenal",
  monthly: "Mensual",
  quarterly: "Trimestral",
  yearly: "Anual",
};

export const RULE_TYPE_LABELS: Record<string, string> = {
  percentage: "Porcentaje",
  fixed: "Monto fijo",
  priority: "Por prioridad",
  conditional: "Condicional",
};

export const ATTRIBUTION_LABELS: Record<string, string> = {
  direct_labor: "Mano de obra directa",
  parts_first: "Repuestos primero (conservador)",
  pro_rata: "Proporcional",
  manual: "Ajuste manual",
};
