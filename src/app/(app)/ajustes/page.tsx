import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/primitives";
import { AjustesClient } from "@/components/ajustes/AjustesClient";

export const dynamic = "force-dynamic";

export default async function AjustesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: settings }, { data: ratesRaw }] = await Promise.all([
    supabase
      .from("user_settings")
      .select("display_name, default_attribution_strategy")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("exchange_rates")
      .select("id, rate, rate_type, effective_date, notes")
      .eq("user_id", user.id)
      .order("effective_date", { ascending: false })
      .limit(10),
  ]);

  return (
    <div>
      <PageHeader
        title="Ajustes"
        subtitle="Configuración de moneda, zona horaria y reglas de atribución del taller."
      />
      <AjustesClient
        displayName={settings?.display_name ?? ""}
        defaultStrategy={settings?.default_attribution_strategy === "pro_rata" ? "pro_rata" : "parts_first"}
        rates={(ratesRaw ?? []) as never[]}
      />
    </div>
  );
}
