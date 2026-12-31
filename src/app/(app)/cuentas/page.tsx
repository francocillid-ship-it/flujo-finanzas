import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/primitives";
import { CuentasClient } from "@/components/cuentas/CuentasClient";
import type { AccountBalance } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function CuentasPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: accountsRaw } = await supabase
    .from("v_account_balances")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_archived", false)
    .order("sort_order", { ascending: true });

  return (
    <div>
      <PageHeader
        title="Cuentas y billeteras"
        subtitle="Efectivo, Mercado Pago, bancos, cuentas en USD y tarjetas de crédito."
      />
      <CuentasClient accounts={(accountsRaw ?? []) as AccountBalance[]} />
    </div>
  );
}
