import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import {
  DEMO_MODE_COOKIE,
  DEMO_SID_COOKIE,
  isLocalMode,
  sanitizeDemoNamespace,
} from "@/lib/local/config";
import { createLocalServerClient } from "@/lib/local/server-client";

export async function createClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();

  if (isLocalMode()) {
    return createLocalServerClient(cookieStore) as unknown as SupabaseClient;
  }

  const isDemo = cookieStore.get(DEMO_MODE_COOKIE)?.value === "1";
  if (isDemo) {
    const sid = cookieStore.get(DEMO_SID_COOKIE)?.value;
    const namespace = sanitizeDemoNamespace(sid) ?? "demo-shared";
    return createLocalServerClient(cookieStore, {
      forceDemo: true,
      namespace,
    }) as unknown as SupabaseClient;
  }

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Server Component context: middleware handles session refresh.
          }
        },
      },
    }
  );
}
