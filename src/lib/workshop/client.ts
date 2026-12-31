import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const DEFAULT_WORKSHOP_TALLER_ID = "f4fad490-7fd2-4042-8f0d-a249038b1117";

export interface WorkshopReadOnlyConfig {
  url: string;
  key: string;
  tallerId: string;
}

export function getWorkshopConfig(): WorkshopReadOnlyConfig | null {
  const url = process.env.WORKSHOP_SUPABASE_URL;
  const key = process.env.WORKSHOP_SUPABASE_SERVICE_ROLE_KEY;
  const tallerId = process.env.WORKSHOP_TALLER_ID || DEFAULT_WORKSHOP_TALLER_ID;

  if (!url || !key) {
    return null;
  }
  return { url, key, tallerId };
}

/**
 * Server-only Supabase client targeting the existing workshop database.
 * STRICT POLICY: Callers may ONLY execute SELECT queries. Never insert, update, or delete.
 */
export function createWorkshopReadOnlyClient(): {
  client: SupabaseClient;
  tallerId: string;
} | null {
  const cfg = getWorkshopConfig();
  if (!cfg) return null;

  const client = createClient(cfg.url, cfg.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return { client, tallerId: cfg.tallerId };
}
