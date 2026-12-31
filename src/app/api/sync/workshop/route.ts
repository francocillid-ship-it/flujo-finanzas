import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { runWorkshopSync } from "@/lib/workshop/sync";

/**
 * Manual sync endpoint for authenticated users (and optional cron trigger guarded by CRON_SYNC_SECRET).
 * Reads the existing workshop database strictly in READ-ONLY mode.
 */
export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const summary = await runWorkshopSync({
      guitaClient: supabase,
      userId: user.id,
      mode: "manual",
    });

    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error en la sincronización.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
