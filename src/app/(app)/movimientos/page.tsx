import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/primitives";
import { MovimientosClient } from "@/components/movimientos/MovimientosClient";
import type { AccountBalance, CategoryRow, TransactionRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function MovimientosPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: accountsRaw }, { data: catsRaw }, { data: txRaw }] = await Promise.all([
    supabase
      .from("v_account_balances")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_archived", false)
      .order("sort_order", { ascending: true }),
    supabase
      .from("categories")
      .select("id, name, kind, icon, color, is_system, is_archived")
      .eq("user_id", user.id)
      .eq("is_archived", false)
      .order("sort_order", { ascending: true }),
    supabase
      .from("transactions")
      .select("*, accounts(name, account_type), categories(name, color)")
      .eq("user_id", user.id)
      .order("tx_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(150),
  ]);

  return (
    <div>
      <PageHeader
        title="Movimientos"
        subtitle="Ingresos, gastos, transferencias internas, compras en cuotas y pagos de resumen."
      />
      <MovimientosClient
        accounts={(accountsRaw ?? []) as AccountBalance[]}
        categories={(catsRaw ?? []) as CategoryRow[]}
        transactions={(txRaw ?? []) as TransactionRow[]}
      />
    </div>
  );
}
