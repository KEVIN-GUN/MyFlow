import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isBrowserDemoMode, isLocalMode } from "@/lib/local/config";
import { createLocalBrowserClient } from "@/lib/local/browser-client";

export function createClient(): SupabaseClient {
  if (isLocalMode() || isBrowserDemoMode()) {
    return createLocalBrowserClient() as unknown as SupabaseClient;
  }

  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
