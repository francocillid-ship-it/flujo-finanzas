"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { parseMoneyInput, toFixed2 } from "@/lib/money";
import { todayAr } from "@/lib/dates";
import { createProposalForIncome } from "@/lib/allocation/server";
import { runWorkshopSync } from "@/lib/workshop/sync";
import type { Currency } from "@/lib/types";

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  data?: unknown;
}

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Tu sesión venció. Volvé a iniciar sesión.");
  return { supabase, user };
}

function revalidateAll() {
  revalidatePath("/");
  revalidatePath("/movimientos");
  revalidatePath("/cuentas");
  revalidatePath("/fondos");
  revalidatePath("/planificacion");
  revalidatePath("/taller");
  revalidatePath("/reportes");
  revalidatePath("/integraciones");
  revalidatePath("/ajustes");
}

function parsePositiveAmount(raw: FormDataEntryValue | string | null): string | null {
  if (typeof raw !== "string") return null;
  const dec = parseMoneyInput(raw);
  if (!dec || dec.lte(0)) return null;
  return dec.toFixed(2);
}

function parseNonNegativeAmount(raw: FormDataEntryValue | string | null): string | null {
  if (typeof raw !== "string") return null;
  const dec = parseMoneyInput(raw);
  if (!dec || dec.lt(0)) return null;
  return dec.toFixed(2);
}

// -----------------------------------------------------------------------------
// ACCOUNTS
// -----------------------------------------------------------------------------
export async function createAccountAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const schema = z.object({
      name: z.string().min(1, "Ingresá un nombre para la cuenta."),
      account_type: z.enum(["cash", "mercadopago", "bank", "savings", "usd", "credit_card", "custom"]),
      currency: z.enum(["ARS", "USD"]),
      institution: z.string().optional(),
      last_four: z.string().max(4).optional(),
      color: z.string().optional(),
    });

    const parsed = schema.safeParse({
      name: String(formData.get("name") ?? "").trim(),
      account_type: formData.get("account_type"),
      currency: formData.get("currency"),
      institution: String(formData.get("institution") ?? "").trim() || undefined,
      last_four: String(formData.get("last_four") ?? "").trim() || undefined,
      color: String(formData.get("color") ?? "#141413"),
    });
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
    }

    const initRaw = String(formData.get("initial_balance") ?? "0").trim();
    const initDec = initRaw === "" ? null : parseMoneyInput(initRaw);
    const initialBalance = initDec ? initDec.toFixed(2) : "0.00";
    const isLiquid = parsed.data.account_type !== "credit_card";

    const { data: acc, error } = await supabase
      .from("accounts")
      .insert({
        user_id: user.id,
        name: parsed.data.name,
        account_type: parsed.data.account_type,
        currency: parsed.data.currency,
        initial_balance: initialBalance,
        is_liquid: isLiquid,
        institution: parsed.data.institution ?? null,
        last_four: parsed.data.last_four ?? null,
        color: parsed.data.color ?? "#141413",
      })
      .select("id")
      .single();

    if (error || !acc) return { ok: false, error: error?.message ?? "No se pudo crear la cuenta." };

    if (parsed.data.account_type === "credit_card") {
      const limitStr = parseNonNegativeAmount(formData.get("credit_limit")) ?? "0.00";
      const closingDay = Math.min(31, Math.max(1, Number(formData.get("closing_day") ?? 25)));
      const dueDay = Math.min(31, Math.max(1, Number(formData.get("due_day") ?? 5)));
      await supabase.from("credit_card_configs").insert({
        account_id: acc.id,
        user_id: user.id,
        credit_limit: limitStr,
        closing_day: closingDay,
        due_day: dueDay,
        settlement_currency: parsed.data.currency,
      });
    }

    revalidateAll();
    return { ok: true, message: "Cuenta creada correctamente." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function archiveAccountAction(accountId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("accounts")
      .update({ is_archived: true })
      .eq("id", accountId)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Cuenta archivada." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

// -----------------------------------------------------------------------------
// TRANSACTIONS (INCOME / EXPENSE / TRANSFER / INSTALLMENTS / CARD PAYMENT)
// -----------------------------------------------------------------------------
export async function createTransactionAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const txType = formData.get("tx_type") as "income" | "expense";
    if (txType !== "income" && txType !== "expense") {
      return { ok: false, error: "Tipo de movimiento inválido." };
    }

    const amount = parsePositiveAmount(formData.get("amount"));
    if (!amount) return { ok: false, error: "Ingresá un monto mayor a cero." };

    const accountId = String(formData.get("account_id") ?? "");
    const { data: account } = await supabase
      .from("accounts")
      .select("id, currency")
      .eq("id", accountId)
      .eq("user_id", user.id)
      .single();

    if (!account) return { ok: false, error: "Seleccioná una cuenta válida." };

    const description = String(formData.get("description") ?? "").trim();
    if (!description) return { ok: false, error: "Ingresá una descripción." };

    const statusRaw = String(formData.get("status") ?? "confirmed");
    const status = statusRaw === "pending" || statusRaw === "planned" ? statusRaw : "confirmed";
    const txDate = String(formData.get("tx_date") ?? todayAr());
    const dueDate = String(formData.get("due_date") ?? "").trim() || null;
    const categoryId = String(formData.get("category_id") ?? "").trim() || null;
    const incomeSource = txType === "income" ? String(formData.get("income_source") ?? "personal") : null;
    const notes = String(formData.get("notes") ?? "").trim() || null;

    const signedAmount = txType === "income" ? amount : `-${amount}`;

    const { data: inserted, error } = await supabase
      .from("transactions")
      .insert({
        user_id: user.id,
        account_id: account.id,
        category_id: categoryId,
        tx_type: txType,
        currency: account.currency,
        amount,
        signed_amount: signedAmount,
        tx_date: txDate,
        due_date: dueDate,
        status,
        description,
        notes,
        income_source: incomeSource,
      })
      .select("id")
      .single();

    if (error || !inserted) return { ok: false, error: error?.message ?? "No se pudo guardar el movimiento." };

    // Auto-generate allocation proposal for confirmed income!
    let proposalId: string | null = null;
    if (txType === "income" && status === "confirmed") {
      proposalId = await createProposalForIncome({
        supabase,
        userId: user.id,
        transactionId: inserted.id,
        amount,
        currency: account.currency as Currency,
      });
    }

    revalidateAll();
    return {
      ok: true,
      message: proposalId
        ? "Ingreso registrado. Se generó una propuesta de asignación para revisar."
        : txType === "income"
        ? "Ingreso registrado."
        : "Gasto registrado.",
      data: { transactionId: inserted.id, proposalId },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function createTransferAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const amount = parsePositiveAmount(formData.get("amount"));
    if (!amount) return { ok: false, error: "Ingresá un monto válido mayor a cero." };

    const { error } = await supabase.rpc("rpc_create_transfer", {
      p_from_account_id: String(formData.get("from_account_id") ?? ""),
      p_to_account_id: String(formData.get("to_account_id") ?? ""),
      p_amount: amount,
      p_tx_date: String(formData.get("tx_date") ?? todayAr()),
      p_description: String(formData.get("description") ?? "Transferencia entre cuentas"),
      p_notes: String(formData.get("notes") ?? "").trim() || null,
    });

    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Transferencia registrada (sin afectar ingresos ni gastos)." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function payCreditCardAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const amount = parsePositiveAmount(formData.get("amount"));
    if (!amount) return { ok: false, error: "Ingresá un monto válido mayor a cero." };

    const stmtId = String(formData.get("statement_id") ?? "").trim() || null;

    const { error } = await supabase.rpc("rpc_pay_credit_card_statement", {
      p_from_account_id: String(formData.get("from_account_id") ?? ""),
      p_card_account_id: String(formData.get("card_account_id") ?? ""),
      p_statement_id: stmtId,
      p_amount: amount,
      p_tx_date: String(formData.get("tx_date") ?? todayAr()),
      p_description: String(formData.get("description") ?? "Pago de resumen de tarjeta"),
    });

    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Resumen pagado como transferencia (sin duplicar gastos)." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function createInstallmentPlanAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const totalAmount = parsePositiveAmount(formData.get("total_amount"));
    if (!totalAmount) return { ok: false, error: "Ingresá el monto total en cuotas." };

    const count = Number(formData.get("installment_count") ?? 1);
    if (!Number.isInteger(count) || count < 1 || count > 120) {
      return { ok: false, error: "Cantidad de cuotas inválida (1 a 120)." };
    }

    const { error } = await supabase.rpc("rpc_create_installment_plan", {
      p_account_id: String(formData.get("account_id") ?? ""),
      p_category_id: String(formData.get("category_id") ?? "").trim() || null,
      p_description: String(formData.get("description") ?? "").trim() || "Compra en cuotas",
      p_total_amount: totalAmount,
      p_installment_count: count,
      p_start_date: String(formData.get("start_date") ?? todayAr()),
    });

    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: `Compra registrada en ${count} cuotas.` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function confirmTransactionStatusAction(
  txId: string,
  status: "confirmed" | "pending" | "planned"
): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { data: tx, error } = await supabase
      .from("transactions")
      .update({ status })
      .eq("id", txId)
      .eq("user_id", user.id)
      .select("id, tx_type, amount, currency")
      .single();
    if (error || !tx) return { ok: false, error: error?.message ?? "No se encontró el movimiento." };

    if (tx.tx_type === "income" && status === "confirmed") {
      await createProposalForIncome({
        supabase,
        userId: user.id,
        transactionId: tx.id,
        amount: toFixed2(tx.amount),
        currency: tx.currency as Currency,
      });
    }

    revalidateAll();
    return { ok: true, message: "Estado actualizado." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function deleteTransactionAction(txId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { data: tx } = await supabase
      .from("transactions")
      .select("id, transfer_group_id, external_workshop_payment_id")
      .eq("id", txId)
      .eq("user_id", user.id)
      .single();
    if (!tx) return { ok: false, error: "Movimiento no encontrado." };

    if (tx.transfer_group_id) {
      await supabase
        .from("transactions")
        .delete()
        .eq("transfer_group_id", tx.transfer_group_id)
        .eq("user_id", user.id);
    } else {
      if (tx.external_workshop_payment_id) {
        await supabase
          .from("external_workshop_payments")
          .update({ linked_transaction_id: null, review_status: "pending_review" })
          .eq("id", tx.external_workshop_payment_id)
          .eq("user_id", user.id);
      }
      await supabase.from("transactions").delete().eq("id", txId).eq("user_id", user.id);
    }

    revalidateAll();
    return { ok: true, message: "Movimiento eliminado." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

// -----------------------------------------------------------------------------
// VIRTUAL FUNDS & GOALS
// -----------------------------------------------------------------------------
export async function createFundAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const name = String(formData.get("name") ?? "").trim();
    if (!name) return { ok: false, error: "Ingresá un nombre para el fondo." };

    const fundType = String(formData.get("fund_type") ?? "custom");
    const currency = formData.get("currency") === "USD" ? "USD" : "ARS";
    const targetRaw = String(formData.get("target_amount") ?? "").trim();
    const targetAmount = targetRaw ? parseNonNegativeAmount(targetRaw) : null;
    const capRaw = String(formData.get("max_cap_amount") ?? "").trim();
    const maxCapAmount = capRaw ? parseNonNegativeAmount(capRaw) : null;
    const isSavings = fundType === "emergency" || fundType === "savings" || formData.get("is_savings") === "on";

    const { error } = await supabase.from("funds").insert({
      user_id: user.id,
      name,
      fund_type: fundType,
      currency,
      target_amount: targetAmount,
      max_cap_amount: maxCapAmount,
      is_savings: isSavings,
      color: String(formData.get("color") ?? "#141413"),
    });

    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Fondo virtual creado." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function createFundMovementAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const fundId = String(formData.get("fund_id") ?? "");
    const amount = parsePositiveAmount(formData.get("amount"));
    if (!amount) return { ok: false, error: "Ingresá un monto mayor a cero." };

    const movementType = String(formData.get("movement_type") ?? "allocate") as
      | "allocate"
      | "release"
      | "spend_from_fund";

    const { data: fund } = await supabase
      .from("funds")
      .select("id, currency")
      .eq("id", fundId)
      .eq("user_id", user.id)
      .single();
    if (!fund) return { ok: false, error: "Fondo no encontrado." };

    const signed = movementType === "allocate" ? amount : `-${amount}`;
    const desc =
      String(formData.get("description") ?? "").trim() ||
      (movementType === "allocate" ? "Asignación manual" : "Liberación de reserva");

    const { error } = await supabase.from("fund_movements").insert({
      user_id: user.id,
      fund_id: fund.id,
      currency: fund.currency,
      movement_type: movementType,
      signed_amount: signed,
      movement_date: String(formData.get("movement_date") ?? todayAr()),
      description: desc,
    });

    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return {
      ok: true,
      message: "Reserva actualizada (esto NO se contabiliza como gasto).",
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function createGoalAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const name = String(formData.get("name") ?? "").trim();
    const targetAmount = parsePositiveAmount(formData.get("target_amount"));
    if (!name || !targetAmount) return { ok: false, error: "Completá nombre y monto objetivo." };

    const { error } = await supabase.from("financial_goals").insert({
      user_id: user.id,
      fund_id: String(formData.get("fund_id") ?? "").trim() || null,
      name,
      currency: formData.get("currency") === "USD" ? "USD" : "ARS",
      target_amount: targetAmount,
      target_date: String(formData.get("target_date") ?? "").trim() || null,
      priority: Number(formData.get("priority") ?? 100),
      notes: String(formData.get("notes") ?? "").trim() || null,
    });

    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Meta financiera creada." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

// -----------------------------------------------------------------------------
// ALLOCATION RULES & PROPOSALS
// -----------------------------------------------------------------------------
export async function createAllocationRuleAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const name = String(formData.get("name") ?? "").trim();
    const fundId = String(formData.get("fund_id") ?? "");
    const ruleType = String(formData.get("rule_type") ?? "percentage");
    const currency = formData.get("currency") === "USD" ? "USD" : "ARS";
    const percentageBase = formData.get("percentage_base") === "remaining" ? "remaining" : "gross";
    const priority = Number(formData.get("priority") ?? 100);
    const rawVal = String(formData.get("value") ?? "0").trim();
    const valueDec = parseMoneyInput(rawVal);

    if (!name || !fundId) return { ok: false, error: "Completá nombre y fondo destino." };

    const conditionConfig: Record<string, unknown> = {};
    if (formData.get("cover_upcoming_commitments") === "on") {
      conditionConfig.cover_upcoming_commitments = true;
    }
    if (formData.get("respect_fund_target") === "on") {
      conditionConfig.respect_fund_target = true;
    }

    const { error } = await supabase.from("allocation_rules").insert({
      user_id: user.id,
      name,
      fund_id: fundId,
      currency,
      rule_type: ruleType,
      value: valueDec ? valueDec.toFixed(4) : "0.0000",
      percentage_base: percentageBase,
      priority,
      condition_config: conditionConfig,
      is_active: true,
    });

    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Regla de asignación creada." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function toggleAllocationRuleAction(ruleId: string, isActive: boolean): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("allocation_rules")
      .update({ is_active: isActive })
      .eq("id", ruleId)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function deleteAllocationRuleAction(ruleId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("allocation_rules")
      .delete()
      .eq("id", ruleId)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Regla eliminada." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function confirmAllocationProposalAction(params: {
  proposalId: string;
  items: Array<{ item_id?: string; fund_id: string; amount: string; reason: string }>;
}): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase.rpc("rpc_confirm_allocation_proposal", {
      p_proposal_id: params.proposalId,
      p_items: params.items,
    });
    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Asignación confirmada en tus fondos virtuales." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function dismissAllocationProposalAction(proposalId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("allocation_proposals")
      .update({ status: "dismissed" })
      .eq("id", proposalId)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Propuesta descartada." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

// -----------------------------------------------------------------------------
// SCHEDULED ITEMS
// -----------------------------------------------------------------------------
export async function createScheduledItemAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const name = String(formData.get("name") ?? "").trim();
    const amount = parsePositiveAmount(formData.get("amount"));
    if (!name || !amount) return { ok: false, error: "Completá nombre y monto." };

    const itemType = String(formData.get("item_type") ?? "recurring_expense");
    const isMandatory =
      itemType === "planned_purchase" ? false : formData.get("is_mandatory") !== "off";

    const { error } = await supabase.from("scheduled_items").insert({
      user_id: user.id,
      item_type: itemType,
      name,
      amount,
      currency: formData.get("currency") === "USD" ? "USD" : "ARS",
      account_id: String(formData.get("account_id") ?? "").trim() || null,
      category_id: String(formData.get("category_id") ?? "").trim() || null,
      fund_id: String(formData.get("fund_id") ?? "").trim() || null,
      frequency: String(formData.get("frequency") ?? "monthly"),
      next_due_date: String(formData.get("next_due_date") ?? todayAr()),
      end_date: String(formData.get("end_date") ?? "").trim() || null,
      is_mandatory: isMandatory,
      is_active: true,
      status: "active",
      notes: String(formData.get("notes") ?? "").trim() || null,
    });

    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Compromiso programado guardado." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function deleteScheduledItemAction(id: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("scheduled_items")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Eliminado." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

// -----------------------------------------------------------------------------
// SETTINGS & FX RATES
// -----------------------------------------------------------------------------
export async function updateSettingsAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const strategy = formData.get("default_attribution_strategy") === "pro_rata" ? "pro_rata" : "parts_first";
    const displayName = String(formData.get("display_name") ?? "").trim();

    const { error } = await supabase
      .from("user_settings")
      .upsert({
        user_id: user.id,
        display_name: displayName,
        default_attribution_strategy: strategy,
      });

    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Configuración guardada." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function addExchangeRateAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const rate = parsePositiveAmount(formData.get("rate"));
    if (!rate) return { ok: false, error: "Ingresá una cotización válida." };

    const { error } = await supabase.from("exchange_rates").insert({
      user_id: user.id,
      base_currency: "USD",
      quote_currency: "ARS",
      rate,
      rate_type: String(formData.get("rate_type") ?? "manual"),
      effective_date: String(formData.get("effective_date") ?? todayAr()),
      notes: String(formData.get("notes") ?? "").trim() || null,
    });

    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Tipo de cambio guardado." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

// -----------------------------------------------------------------------------
// WORKSHOP SYNC & PAYMENT CONFIRMATION
// -----------------------------------------------------------------------------
export async function syncWorkshopNowAction(): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const summary = await runWorkshopSync({
      guitaClient: supabase,
      userId: user.id,
      mode: "manual",
    });
    revalidateAll();
    return {
      ok: true,
      message: `Sincronización completa: ${summary.ordersSeen} órdenes, ${summary.paymentsInserted} cobros nuevos, ${summary.paymentsUpdated} actualizados, ${summary.expensesSynced} gastos del taller.`,
      data: summary,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error al sincronizar el taller." };
  }
}

export async function confirmWorkshopPaymentAction(params: {
  workshopPaymentId: string;
  accountId: string;
  overrideLaborAmount?: string | null;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const override =
      params.overrideLaborAmount !== undefined &&
      params.overrideLaborAmount !== null &&
      params.overrideLaborAmount.trim() !== ""
        ? parseNonNegativeAmount(params.overrideLaborAmount)
        : null;

    const { data: txId, error } = await supabase.rpc("rpc_confirm_workshop_payment", {
      p_workshop_payment_id: params.workshopPaymentId,
      p_account_id: params.accountId,
      p_override_labor_amount: override,
    });

    if (error) return { ok: false, error: error.message };

    let proposalId: string | null = null;
    if (txId) {
      const { data: tx } = await supabase
        .from("transactions")
        .select("id, amount, currency")
        .eq("id", txId)
        .eq("user_id", user.id)
        .single();
      if (tx) {
        proposalId = await createProposalForIncome({
          supabase,
          userId: user.id,
          transactionId: tx.id,
          amount: toFixed2(tx.amount),
          currency: tx.currency as Currency,
        });
      }
    }

    revalidateAll();
    return {
      ok: true,
      message: txId
        ? proposalId
          ? "Mano de obra acreditada y propuesta de asignación generada."
          : "Mano de obra acreditada en la cuenta seleccionada."
        : "Cobro confirmado como reembolso de repuestos (sin ingreso personal).",
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}

export async function ignoreWorkshopPaymentAction(workshopPaymentId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("external_workshop_payments")
      .update({ review_status: "ignored" })
      .eq("id", workshopPaymentId)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
    revalidateAll();
    return { ok: true, message: "Cobro ignorado." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado." };
  }
}
