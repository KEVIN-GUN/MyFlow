import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_MODE_COOKIE, isLocalMode, LOCAL_SESSION_COOKIE } from "@/lib/local/config";
import { parseLocalSessionCookie } from "@/lib/local/session";

const PUBLIC_PATHS = ["/auth/login", "/auth/register", "/auth/callback", "/privacy", "/terms"];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;

  // Local-first mode: Edge-safe cookie session handling (no external Supabase network calls)
  if (isLocalMode()) {
    if (pathname.startsWith("/api/local")) {
      return supabaseResponse;
    }

    const rawCookie = request.cookies.get(LOCAL_SESSION_COOKIE)?.value;
    const parsed = parseLocalSessionCookie(rawCookie);

    const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
    const isPendingPage = pathname.startsWith("/auth/pending");

    if (parsed.state === "signed_out") {
      if (!isPublic && !pathname.startsWith("/api/")) {
        const url = request.nextUrl.clone();
        url.pathname = "/auth/login";
        return NextResponse.redirect(url);
      }
      return supabaseResponse;
    }

    if (parsed.state === "implicit_demo") {
      if (pathname === "/") {
        const url = request.nextUrl.clone();
        url.pathname = "/dashboard";
        return NextResponse.redirect(url);
      }
      return supabaseResponse;
    }

    const isApproved = parsed.session.isApproved === true;

    if (!isApproved && !isPendingPage && !pathname.startsWith("/auth/callback") && !pathname.startsWith("/api/")) {
      const url = request.nextUrl.clone();
      url.pathname = "/auth/pending";
      return NextResponse.redirect(url);
    }

    if (isApproved && (isPublic || isPendingPage || pathname === "/")) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }

    return supabaseResponse;
  }

  // Production Demo Mode: isolated sandbox without hitting Supabase Auth
  if (request.cookies.get(DEMO_MODE_COOKIE)?.value === "1") {
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // Allow demo entry/exit endpoint without active Supabase session
  if (pathname.startsWith("/api/local/")) {
    return supabaseResponse;
  }

  // Real Supabase mode
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  const isPendingPage = pathname.startsWith("/auth/pending");

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/login";
    return NextResponse.redirect(url);
  }

  if (user) {
    const APPROVED_COOKIE = "myflow_approved_uid";
    const cachedUid = request.cookies.get(APPROVED_COOKIE)?.value;
    let isApproved = cachedUid === user.id;

    if (!isApproved) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_approved")
        .eq("id", user.id)
        .maybeSingle();

      isApproved = profile?.is_approved === true;
      if (isApproved) {
        supabaseResponse.cookies.set(APPROVED_COOKIE, user.id, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          maxAge: 300,
          path: "/",
        });
      }
    }

    if (!isApproved && !isPendingPage && !pathname.startsWith("/auth/callback")) {
      const url = request.nextUrl.clone();
      url.pathname = "/auth/pending";
      return NextResponse.redirect(url);
    }

    if (isApproved && (isPublic || isPendingPage || pathname === "/")) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
