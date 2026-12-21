/**
 * Local-first & Production Demo Mode detection (Edge, Node, and Browser safe).
 *
 * Activates Local Mode when:
 * 1. NEXT_PUBLIC_LOCAL_MODE is explicitly "true" / "1"
 * 2. NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is missing
 * 3. NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is a placeholder
 */
export function isLocalMode(): boolean {
  const explicit = process.env.NEXT_PUBLIC_LOCAL_MODE?.trim().toLowerCase();
  if (explicit === "true" || explicit === "1") {
    return true;
  }
  if (explicit === "false" || explicit === "0") {
    // Only honor explicit false if real Supabase credentials are actually present
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
    if (url && key && !isPlaceholderValue(url) && !isPlaceholderValue(key)) {
      return false;
    }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

  if (!url || !key) return true;
  if (isPlaceholderValue(url) || isPlaceholderValue(key)) return true;

  return false;
}

function isPlaceholderValue(val: string): boolean {
  const lower = val.toLowerCase();
  return (
    lower.includes("your-project-id") ||
    lower.includes("your-supabase") ||
    lower.includes("placeholder") ||
    lower === "https://example.supabase.co"
  );
}

export const LOCAL_SESSION_COOKIE = "myflow_local_session";
export const LOCAL_SIGNED_OUT_VALUE = "signed_out";

export const DEMO_MODE_COOKIE = "myflow_demo_mode";
export const DEMO_SID_COOKIE = "myflow_demo_sid";

export const DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";
export const DEMO_USER_EMAIL = "demo@myflow.local";
export const DEMO_USER_NAME = "Raka Pratama";

export function isBrowserDemoMode(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie
    .split(";")
    .some((part) => part.trim() === `${DEMO_MODE_COOKIE}=1`);
}

export function clearBrowserDemoCookies(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${DEMO_MODE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  document.cookie = `${DEMO_SID_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function sanitizeDemoNamespace(sid?: string | null): string | undefined {
  if (!sid) return undefined;
  const cleaned = sid.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  return cleaned ? `demo-${cleaned}` : undefined;
}
