import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// The only place that reads the Supabase settings (Next.js Data Access Layer guidance).
// The publishable key can only READ career data: every table has a select-only RLS
// policy and the retrieval functions run with the caller's rights (ADR-0006).
// It is still kept server-side (no NEXT_PUBLIC_ prefix): the browser never needs it.

let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    // Name the missing setting, never its value.
    throw new Error(`Missing server setting: ${!url ? "SUPABASE_URL" : "SUPABASE_PUBLISHABLE_KEY"}`);
  }
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
