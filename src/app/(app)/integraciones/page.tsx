import Link from "next/link";
import { Mail, Wallet, Wrench } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getWorkshopConfig } from "@/lib/workshop/client";
import { formatDateAr } from "@/lib/dates";
import { PageHeader, StatusBadge } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function IntegracionesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const isWorkshopConfigured = getWorkshopConfig() !== null;
  const { data: conns } = await supabase
    .from("integration_connections")
    .select("*")
    .eq("user_id", user.id);

  const workshopConn = (conns ?? []).find((c) => c.provider === "workshop_supabase");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integraciones externas"
        subtitle="Arquitectura modular preparada para importaciones en modo solo lectura y revisión previa."
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Workshop Supabase (Active) */}
        <div className="surface rounded-md p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Wrench className="w-5 h-5 text-[var(--ink-primary)]" />
              <StatusBadge tone={isWorkshopConfigured ? "positive" : "warning"}>
                {isWorkshopConfigured ? "Activa (Solo lectura)" : "Pendiente clave servidor"}
              </StatusBadge>
            </div>
            <h2 className="text-sm font-semibold">Taller Mecánico (Supabase)</h2>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              Lee órdenes de trabajo, cobros registrados en <code>partes</code> y gastos operativos sin modificar nunca la app del taller. Detección idempotente de duplicados mediante SHA-256 determinístico.
            </p>
            {workshopConn?.last_synced_at && (
              <p className="text-[11px] text-[var(--ink-muted)]">
                Última sync: {formatDateAr(workshopConn.last_synced_at)}
              </p>
            )}
          </div>
          <Link href="/taller" className="btn-primary w-full">
            Administrar taller
          </Link>
        </div>

        {/* Mercado Pago (Planned Architecture) */}
        <div className="surface rounded-md p-5 flex flex-col justify-between gap-4 opacity-90">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Wallet className="w-5 h-5 text-[var(--ink-secondary)]" />
              <StatusBadge tone="neutral">Próximamente</StatusBadge>
            </div>
            <h2 className="text-sm font-semibold">Mercado Pago</h2>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              Base de datos lista (<code>external_inbox_events</code>) para futura autorización OAuth, importación de reportes de actividad, transferencias entrantes/salientes y detección de duplicados. No implementado en esta etapa inicial.
            </p>
          </div>
          <button type="button" disabled className="btn-secondary w-full">
            Planificado
          </button>
        </div>

        {/* Gmail (Planned Architecture) */}
        <div className="surface rounded-md p-5 flex flex-col justify-between gap-4 opacity-90">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Mail className="w-5 h-5 text-[var(--ink-secondary)]" />
              <StatusBadge tone="neutral">Próximamente</StatusBadge>
            </div>
            <h2 className="text-sm font-semibold">Gmail (solo lectura)</h2>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              Base de datos lista para futura lectura OAuth filtrando comprobantes, facturas y avisos de transferencias. Cada detección se presentará para revisión antes de confirmarse. No implementado en esta etapa inicial.
            </p>
          </div>
          <button type="button" disabled className="btn-secondary w-full">
            Planificado
          </button>
        </div>
      </div>
    </div>
  );
}
