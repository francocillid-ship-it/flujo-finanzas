import type { SupabaseClient } from "@supabase/supabase-js";
import { toDateAr } from "@/lib/dates";
import { toFixed2 } from "@/lib/money";
import { createWorkshopReadOnlyClient } from "@/lib/workshop/client";
import {
  parseWorkshopOrder,
  WORKSHOP_SOURCE_SYSTEM,
  type RawWorkshopOrder,
} from "@/lib/workshop/parser";

export interface WorkshopSyncSummary {
  syncRunId: string;
  ordersSeen: number;
  paymentsInserted: number;
  paymentsUpdated: number;
  paymentsUnchanged: number;
  expensesSynced: number;
  anomaliesCount: number;
}

interface WorkshopTrabajoRow extends RawWorkshopOrder {
  clientes?: { nombre?: string | null; apellido?: string | null } | Array<{ nombre?: string | null; apellido?: string | null }> | null;
  vehiculos?: { marca?: string | null; modelo?: string | null; matricula?: string | null } | Array<{ marca?: string | null; modelo?: string | null; matricula?: string | null }> | null;
}

interface WorkshopGastoRow {
  id: string;
  taller_id: string;
  fecha: string;
  descripcion: string;
  monto: number | string;
  categoria?: string | null;
  es_fijo?: boolean | null;
}

/**
 * Performs an idempotent, strictly READ-ONLY synchronization from the workshop Supabase DB
 * into Guita's isolated external_workshop_* mirror tables.
 */
export async function runWorkshopSync(params: {
  guitaClient: SupabaseClient;
  userId: string;
  mode: "initial" | "manual" | "scheduled";
}): Promise<WorkshopSyncSummary> {
  const { guitaClient, userId, mode } = params;

  const workshop = createWorkshopReadOnlyClient();
  if (!workshop) {
    throw new Error(
      "Falta configurar WORKSHOP_SUPABASE_SERVICE_ROLE_KEY en el servidor para sincronizar el taller."
    );
  }

  // Load user's preferred attribution strategy
  const { data: settings } = await guitaClient
    .from("user_settings")
    .select("default_attribution_strategy, workshop_taller_id")
    .eq("user_id", userId)
    .maybeSingle();

  const strategy =
    settings?.default_attribution_strategy === "pro_rata" ? "pro_rata" : "parts_first";
  const targetTallerId = settings?.workshop_taller_id ?? workshop.tallerId;

  // Record sync run start
  const { data: runRow, error: runErr } = await guitaClient
    .from("sync_runs")
    .insert({
      user_id: userId,
      source_system: WORKSHOP_SOURCE_SYSTEM,
      mode,
      status: "running",
    })
    .select("id")
    .single();

  if (runErr || !runRow) {
    throw new Error("No se pudo iniciar el registro de sincronización.");
  }

  const syncRunId = runRow.id as string;

  try {
    // 1. READ-ONLY SELECT from public.trabajos (never modifies workshop DB)
    const { data: rawOrders, error: ordersErr } = await workshop.client
      .from("trabajos")
      .select(
        "id, taller_id, descripcion, partes, costo_mano_de_obra, costo_estimado, status, fecha_entrada, fecha_programada, fecha_salida, is_quick_budget, clientes(nombre, apellido), vehiculos(marca, modelo, matricula)"
      )
      .eq("taller_id", targetTallerId)
      .neq("status", "Presupuesto")
      .order("fecha_entrada", { ascending: false });

    if (ordersErr) {
      throw new Error(`Error al leer trabajos del taller: ${ordersErr.message}`);
    }

    // 2. READ-ONLY SELECT from public.gastos
    const { data: rawExpenses, error: expErr } = await workshop.client
      .from("gastos")
      .select("id, taller_id, fecha, descripcion, monto, categoria, es_fijo")
      .eq("taller_id", targetTallerId)
      .order("fecha", { ascending: false });

    if (expErr) {
      throw new Error(`Error al leer gastos del taller: ${expErr.message}`);
    }

    // Fetch existing payment mirrors to detect insert vs update vs unchanged accurately
    const { data: existingPayments } = await guitaClient
      .from("external_workshop_payments")
      .select("id, external_payment_id, amount, labor_amount, parts_amount, attribution_strategy, review_status")
      .eq("user_id", userId)
      .eq("source_system", WORKSHOP_SOURCE_SYSTEM);

    const existingMap = new Map(
      (existingPayments ?? []).map((p) => [p.external_payment_id as string, p])
    );

    let ordersSeen = 0;
    let paymentsInserted = 0;
    let paymentsUpdated = 0;
    let paymentsUnchanged = 0;
    let anomaliesCount = 0;

    const nowIso = new Date().toISOString();

    for (const row of (rawOrders ?? []) as WorkshopTrabajoRow[]) {
      ordersSeen++;
      const cliente = Array.isArray(row.clientes) ? row.clientes[0] : row.clientes;
      const vehiculo = Array.isArray(row.vehiculos) ? row.vehiculos[0] : row.vehiculos;

      const clientLabel = cliente
        ? [cliente.nombre, cliente.apellido].filter(Boolean).join(" ").trim() || null
        : null;
      const vehicleLabel = vehiculo
        ? [vehiculo.marca, vehiculo.modelo, vehiculo.matricula].filter(Boolean).join(" ").trim() || null
        : null;

      const parsed = parseWorkshopOrder(
        {
          ...row,
          client_label: clientLabel,
          vehicle_label: vehicleLabel,
        },
        strategy
      );

      if (parsed.has_anomaly) anomaliesCount++;

      const { data: upsertedOrder, error: orderUpErr } = await guitaClient
        .from("external_workshop_orders")
        .upsert(
          {
            user_id: userId,
            source_system: WORKSHOP_SOURCE_SYSTEM,
            external_work_order_id: parsed.external_work_order_id,
            taller_id: parsed.taller_id,
            client_label: parsed.client_label,
            vehicle_label: parsed.vehicle_label,
            description: parsed.description,
            status: parsed.status,
            entry_date: parsed.entry_date,
            scheduled_date: parsed.scheduled_date,
            exit_date: parsed.exit_date,
            costo_estimado: parsed.costo_estimado,
            costo_mano_de_obra_raw: parsed.costo_mano_de_obra_raw,
            labor_billed: parsed.labor_billed,
            parts_workshop_billed: parsed.parts_workshop_billed,
            parts_client_direct: parsed.parts_client_direct,
            billable_total: parsed.billable_total,
            total_paid: parsed.total_paid,
            labor_collected_est: parsed.labor_collected_est,
            outstanding_total: parsed.outstanding_total,
            outstanding_labor: parsed.outstanding_labor,
            has_anomaly: parsed.has_anomaly,
            anomaly_note: parsed.anomaly_note,
            raw_payload: row,
            last_synced_at: nowIso,
          },
          { onConflict: "user_id,source_system,external_work_order_id" }
        )
        .select("id")
        .single();

      if (orderUpErr || !upsertedOrder) {
        throw new Error(`Error al guardar orden ${parsed.external_work_order_id}: ${orderUpErr?.message}`);
      }

      const orderId = upsertedOrder.id as string;

      for (const p of parsed.payments) {
        const prev = existingMap.get(p.external_payment_id);
        if (!prev) {
          const { error: pErr } = await guitaClient.from("external_workshop_payments").insert({
            user_id: userId,
            order_id: orderId,
            source_system: WORKSHOP_SOURCE_SYSTEM,
            external_payment_id: p.external_payment_id,
            external_work_order_id: p.external_work_order_id,
            currency: p.currency,
            amount: p.amount,
            raw_payment_type: p.raw_payment_type,
            attribution_strategy: p.attribution_strategy,
            labor_amount: p.labor_amount,
            parts_amount: p.parts_amount,
            materials_amount: p.materials_amount,
            payment_date: p.payment_date,
            payment_date_ar: p.payment_date_ar,
            review_status: "pending_review",
            raw_payload: p.raw_payload,
            first_synced_at: nowIso,
            last_synced_at: nowIso,
          });
          if (pErr) {
            throw new Error(`Error al importar pago: ${pErr.message}`);
          }
          paymentsInserted++;
        } else {
          // Preserve manual overrides & confirmed review status!
          const isManualOrConfirmed =
            prev.attribution_strategy === "manual" || prev.review_status === "confirmed";
          const changed =
            !isManualOrConfirmed &&
            (toFixed2(prev.amount) !== p.amount ||
              toFixed2(prev.labor_amount) !== p.labor_amount ||
              toFixed2(prev.parts_amount) !== p.parts_amount);

          if (changed) {
            await guitaClient
              .from("external_workshop_payments")
              .update({
                order_id: orderId,
                amount: p.amount,
                labor_amount: p.labor_amount,
                parts_amount: p.parts_amount,
                attribution_strategy: p.attribution_strategy,
                raw_payload: p.raw_payload,
                last_synced_at: nowIso,
              })
              .eq("id", prev.id);
            paymentsUpdated++;
          } else {
            paymentsUnchanged++;
          }
        }
      }
    }

    // 3. Upsert workshop operating expenses (read-only mirror, separate from personal expenses)
    let expensesSynced = 0;
    for (const g of (rawExpenses ?? []) as WorkshopGastoRow[]) {
      const { error: gErr } = await guitaClient
        .from("external_workshop_expenses")
        .upsert(
          {
            user_id: userId,
            source_system: WORKSHOP_SOURCE_SYSTEM,
            external_expense_id: g.id,
            taller_id: g.taller_id,
            expense_date: g.fecha,
            expense_date_ar: toDateAr(g.fecha),
            description: g.descripcion,
            amount: toFixed2(g.monto),
            currency: "ARS",
            category: g.categoria ?? "Otros",
            is_fixed: Boolean(g.es_fijo),
            raw_payload: g,
            last_synced_at: nowIso,
          },
          { onConflict: "user_id,source_system,external_expense_id" }
        );
      if (!gErr) expensesSynced++;
    }

    const summary: WorkshopSyncSummary = {
      syncRunId,
      ordersSeen,
      paymentsInserted,
      paymentsUpdated,
      paymentsUnchanged,
      expensesSynced,
      anomaliesCount,
    };

    await guitaClient
      .from("sync_runs")
      .update({
        status: "completed",
        orders_seen: ordersSeen,
        payments_inserted: paymentsInserted,
        payments_updated: paymentsUpdated,
        payments_unchanged: paymentsUnchanged,
        expenses_synced: expensesSynced,
        anomalies_count: anomaliesCount,
        summary,
        finished_at: new Date().toISOString(),
      })
      .eq("id", syncRunId);

    await guitaClient
      .from("integration_connections")
      .upsert(
        {
          user_id: userId,
          provider: "workshop_supabase",
          status: "connected",
          display_label: "Taller Mecánico (Supabase Read-Only)",
          last_synced_at: nowIso,
          metadata: { taller_id: targetTallerId, last_summary: summary },
        },
        { onConflict: "user_id,provider" }
      );

    return summary;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error desconocido en la sincronización.";
    await guitaClient
      .from("sync_runs")
      .update({
        status: "failed",
        error_message: message,
        finished_at: new Date().toISOString(),
      })
      .eq("id", syncRunId);
    throw err;
  }
}
