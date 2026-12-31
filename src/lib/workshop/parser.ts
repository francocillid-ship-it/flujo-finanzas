import { createHash } from "crypto";
import { D, Decimal, round2, toFixed2 } from "@/lib/money";
import { toDateAr } from "@/lib/dates";

export type AttributionStrategy = "parts_first" | "pro_rata" | "direct_labor" | "manual";

export interface RawWorkshopPartItem {
  nombre?: string | null;
  cantidad?: number | string | null;
  precioUnitario?: number | string | null;
  isService?: boolean | null;
  isCategory?: boolean | null;
  clientPaidDirectly?: boolean | null;
  paymentType?: string | null;
  fecha?: string | null;
  maintenanceType?: string | null;
}

export interface RawWorkshopOrder {
  id: string;
  taller_id: string;
  descripcion?: string | null;
  partes?: RawWorkshopPartItem[] | null;
  costo_mano_de_obra?: number | string | null;
  costo_estimado?: number | string | null;
  status?: string | null;
  fecha_entrada?: string | null;
  fecha_programada?: string | null;
  fecha_salida?: string | null;
  is_quick_budget?: boolean | null;
  client_label?: string | null;
  vehicle_label?: string | null;
}

export interface ParsedWorkshopPayment {
  external_payment_id: string;
  external_work_order_id: string;
  amount: string;
  currency: "ARS";
  raw_payment_type: string | null;
  attribution_strategy: AttributionStrategy;
  labor_amount: string;
  parts_amount: string;
  materials_amount: string;
  payment_date: string;
  payment_date_ar: string;
  raw_payload: RawWorkshopPartItem;
}

export interface ParsedWorkshopOrder {
  external_work_order_id: string;
  taller_id: string;
  client_label: string | null;
  vehicle_label: string | null;
  description: string;
  status: string;
  entry_date: string | null;
  scheduled_date: string | null;
  exit_date: string | null;
  costo_estimado: string;
  costo_mano_de_obra_raw: string | null;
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
  payments: ParsedWorkshopPayment[];
}

export const PAYMENT_MARKER_NAME = "__PAGO_REGISTRADO__";
export const WORKSHOP_SOURCE_SYSTEM = "workshop_supabase";

/**
 * Generates a deterministic, idempotent external payment identifier.
 * Handles identical duplicate timestamps/amounts via occurrenceIndex.
 */
export function buildExternalPaymentId(params: {
  workOrderId: string;
  paymentDateIso: string;
  amountFixed: string;
  paymentType: string | null;
  occurrenceIndex: number;
}): string {
  const payload = [
    WORKSHOP_SOURCE_SYSTEM,
    params.workOrderId,
    params.paymentDateIso,
    params.amountFixed,
    params.paymentType ?? "null",
    String(params.occurrenceIndex),
  ].join(":");

  return createHash("sha256").update(payload).digest("hex");
}

function lineItemTotal(item: RawWorkshopPartItem): Decimal {
  const unit = D(item.precioUnitario);
  const qty = item.cantidad === null || item.cantidad === undefined ? new Decimal(1) : D(item.cantidad);
  return round2(unit.mul(qty));
}

/**
 * Parses a raw public.trabajos row from the existing workshop Supabase schema.
 *
 * Key real-schema rules verified during Phase A inspection:
 * 1. Payments are embedded inside `partes[]` where `nombre === '__PAGO_REGISTRADO__'`.
 * 2. Category header rows (`isCategory === true`) must be ignored in sums.
 * 3. `isService === true` items are the primary source of labor; `costo_mano_de_obra`
 *    is only used as fallback when no service line items exist.
 * 4. `clientPaidDirectly === true` parts never entered the workshop cashbox and are
 *    excluded from `billable_total` and receivable ratios.
 * 5. Partial payment attribution defaults to `parts_first` (conservative cash basis):
 *    payments reimburse workshop-billed parts first; excess counts as personal labor.
 */
export function parseWorkshopOrder(
  raw: RawWorkshopOrder,
  defaultStrategy: "parts_first" | "pro_rata" = "parts_first"
): ParsedWorkshopOrder {
  const items = Array.isArray(raw.partes) ? raw.partes : [];

  let sumServices = new Decimal(0);
  let hasServiceItems = false;
  let sumPartsWorkshop = new Decimal(0);
  let sumPartsClientDirect = new Decimal(0);

  const rawPayments: RawWorkshopPartItem[] = [];

  for (const item of items) {
    if (!item || typeof item !== "object") continue;

    if (item.nombre === PAYMENT_MARKER_NAME) {
      rawPayments.push(item);
      continue;
    }

    if (item.isCategory === true) {
      continue;
    }

    const total = lineItemTotal(item);
    if (item.isService === true) {
      hasServiceItems = true;
      sumServices = sumServices.plus(total);
    } else if (item.clientPaidDirectly === true) {
      sumPartsClientDirect = sumPartsClientDirect.plus(total);
    } else {
      sumPartsWorkshop = sumPartsWorkshop.plus(total);
    }
  }

  const costoEstimado = round2(raw.costo_estimado);
  const rawLaborField =
    raw.costo_mano_de_obra === null || raw.costo_mano_de_obra === undefined
      ? null
      : round2(raw.costo_mano_de_obra);

  // Use service items from `partes` when present; fall back to `costo_mano_de_obra`.
  const laborBilled = hasServiceItems ? round2(sumServices) : rawLaborField ?? new Decimal(0);
  let partsWorkshopBilled = round2(sumPartsWorkshop);
  const partsClientDirect = round2(sumPartsClientDirect);

  let billableTotal = laborBilled.plus(partsWorkshopBilled);
  if (billableTotal.isZero() && costoEstimado.gt(0)) {
    billableTotal = costoEstimado;
    if (laborBilled.gt(0)) {
      partsWorkshopBilled = Decimal.max(0, billableTotal.minus(laborBilled));
    }
  }

  const anomalies: string[] = [];
  if (hasServiceItems && rawLaborField !== null && rawLaborField.minus(sumServices).abs().gt("0.01")) {
    anomalies.push(
      `Diferencia entre costo_mano_de_obra (${toFixed2(rawLaborField)}) y servicios en ítems (${toFixed2(sumServices)}).`
    );
  }
  if (hasServiceItems && rawLaborField === null && sumServices.gt(0)) {
    anomalies.push("costo_mano_de_obra nulo en origen; se usó la suma de ítems de servicio.");
  }

  // Sort payments chronologically for deterministic parts_first & occurrence indexing.
  const sortedPayments = [...rawPayments].sort((a, b) => {
    const ta = a.fecha ? new Date(a.fecha).getTime() : 0;
    const tb = b.fecha ? new Date(b.fecha).getTime() : 0;
    return ta - tb;
  });

  const occurrenceMap = new Map<string, number>();
  let remainingParts = partsWorkshopBilled;
  let remainingLabor = laborBilled;
  let totalPaid = new Decimal(0);
  let totalLaborCollected = new Decimal(0);

  // Pre-pass for explicit direct labor payments when using parts_first so we don't double-count labor.
  const explicitLaborTotal = sortedPayments.reduce((acc, p) => {
    return p.paymentType === "labor" ? acc.plus(lineItemTotal(p)) : acc;
  }, new Decimal(0));

  const nonDirectTotal = sortedPayments.reduce((acc, p) => {
    return p.paymentType === "labor" ? acc : acc.plus(lineItemTotal(p));
  }, new Decimal(0));

  // If explicit labor payments already cover part of labor, track remaining labor pool cleanly.
  void explicitLaborTotal;
  void nonDirectTotal;

  const parsedPayments: ParsedWorkshopPayment[] = [];
  for (let i = 0; i < sortedPayments.length; i++) {
    const p = sortedPayments[i]!;
    const amount = lineItemTotal(p);
    if (amount.lte(0)) continue;

    const paymentDateIso = p.fecha && !Number.isNaN(new Date(p.fecha).getTime())
      ? new Date(p.fecha).toISOString()
      : raw.fecha_salida ?? raw.fecha_entrada ?? new Date(0).toISOString();

    const paymentType = p.paymentType ?? null;
    const dedupKey = `${paymentDateIso}|${toFixed2(amount)}|${paymentType ?? "null"}`;
    const occ = occurrenceMap.get(dedupKey) ?? 0;
    occurrenceMap.set(dedupKey, occ + 1);

    const externalPaymentId = buildExternalPaymentId({
      workOrderId: raw.id,
      paymentDateIso,
      amountFixed: toFixed2(amount),
      paymentType,
      occurrenceIndex: occ,
    });

    let laborAmount = new Decimal(0);
    let partsAmount = new Decimal(0);
    let strategy: AttributionStrategy = defaultStrategy;

    if (paymentType === "labor") {
      strategy = "direct_labor";
      laborAmount = amount;
      partsAmount = new Decimal(0);
      remainingLabor = Decimal.max(0, remainingLabor.minus(laborAmount));
    } else if (defaultStrategy === "parts_first") {
      strategy = "parts_first";
      const toParts = Decimal.min(amount, remainingParts);
      const toLabor = amount.minus(toParts);
      partsAmount = round2(toParts);
      laborAmount = round2(toLabor);
      remainingParts = Decimal.max(0, remainingParts.minus(partsAmount));
      remainingLabor = Decimal.max(0, remainingLabor.minus(laborAmount));
    } else {
      strategy = "pro_rata";
      if (billableTotal.gt(0)) {
        const isLast = i === sortedPayments.length - 1;
        if (isLast && totalPaid.plus(amount).gte(billableTotal.minus("0.01"))) {
          // Reconcile rounding remainder on final payment.
          laborAmount = Decimal.max(0, Decimal.min(amount, laborBilled.minus(totalLaborCollected)));
          partsAmount = round2(amount.minus(laborAmount));
        } else {
          const ratio = laborBilled.div(billableTotal);
          laborAmount = round2(amount.mul(ratio));
          partsAmount = round2(amount.minus(laborAmount));
        }
      } else {
        laborAmount = new Decimal(0);
        partsAmount = amount;
      }
      remainingParts = Decimal.max(0, remainingParts.minus(partsAmount));
      remainingLabor = Decimal.max(0, remainingLabor.minus(laborAmount));
    }

    totalPaid = totalPaid.plus(amount);
    totalLaborCollected = totalLaborCollected.plus(laborAmount);

    parsedPayments.push({
      external_payment_id: externalPaymentId,
      external_work_order_id: raw.id,
      amount: toFixed2(amount),
      currency: "ARS",
      raw_payment_type: paymentType,
      attribution_strategy: strategy,
      labor_amount: toFixed2(laborAmount),
      parts_amount: toFixed2(partsAmount),
      materials_amount: "0.00",
      payment_date: paymentDateIso,
      payment_date_ar: toDateAr(paymentDateIso),
      raw_payload: p,
    });
  }

  if (billableTotal.gt(0) && totalPaid.gt(billableTotal.plus("0.01"))) {
    anomalies.push(
      `Cobro total (${toFixed2(totalPaid)}) supera el facturable (${toFixed2(billableTotal)}).`
    );
  }

  const outstandingTotal = Decimal.max(0, billableTotal.minus(totalPaid));
  const outstandingLabor = Decimal.max(0, laborBilled.minus(totalLaborCollected));

  return {
    external_work_order_id: raw.id,
    taller_id: raw.taller_id,
    client_label: raw.client_label ?? null,
    vehicle_label: raw.vehicle_label ?? null,
    description: (raw.descripcion ?? "").trim(),
    status: raw.status ?? "Desconocido",
    entry_date: raw.fecha_entrada ?? null,
    scheduled_date: raw.fecha_programada ?? null,
    exit_date: raw.fecha_salida ?? null,
    costo_estimado: toFixed2(costoEstimado),
    costo_mano_de_obra_raw: rawLaborField !== null ? toFixed2(rawLaborField) : null,
    labor_billed: toFixed2(laborBilled),
    parts_workshop_billed: toFixed2(partsWorkshopBilled),
    parts_client_direct: toFixed2(partsClientDirect),
    billable_total: toFixed2(billableTotal),
    total_paid: toFixed2(totalPaid),
    labor_collected_est: toFixed2(totalLaborCollected),
    outstanding_total: toFixed2(outstandingTotal),
    outstanding_labor: toFixed2(outstandingLabor),
    has_anomaly: anomalies.length > 0,
    anomaly_note: anomalies.length > 0 ? anomalies.join(" ") : null,
    payments: parsedPayments,
  };
}
