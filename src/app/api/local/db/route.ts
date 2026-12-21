import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  DEMO_MODE_COOKIE,
  DEMO_SID_COOKIE,
  DEMO_USER_ID,
  isLocalMode,
  LOCAL_SESSION_COOKIE,
  LOCAL_SIGNED_OUT_VALUE,
  sanitizeDemoNamespace,
} from "@/lib/local/config";
import {
  localApproveUser,
  localSignInDemo,
  localSignInWithPassword,
  localSignUp,
  resolveLocalUserFromCookie,
} from "@/lib/local/auth-engine";
import { executeLocalQuery } from "@/lib/local/query-engine";
import { encodeLocalSessionCookie, type LocalSessionCookie } from "@/lib/local/session";
import type { SerializedQuery } from "@/lib/local/types";

const COOKIE_OPTIONS = {
  path: "/",
  httpOnly: false,
  sameSite: "lax" as const,
  maxAge: 60 * 60 * 24 * 30, // 30 days
};

const DEMO_COOKIE_OPTIONS = {
  path: "/",
  httpOnly: false,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  maxAge: 60 * 60 * 24, // 24 hours
};

function attachSessionCookie(res: NextResponse, session: LocalSessionCookie) {
  res.cookies.set(LOCAL_SESSION_COOKIE, encodeLocalSessionCookie(session), COOKIE_OPTIONS);
}

export async function POST(request: NextRequest) {
  const localMode = isLocalMode();
  const isDemoSession = request.cookies.get(DEMO_MODE_COOKIE)?.value === "1";

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = body.kind === "auth" ? String(body.action ?? "") : "";

    // In production (non-local mode), allow ONLY entering/exiting Demo Mode or querying within an active Demo Mode session
    if (!localMode) {
      const isAllowedProdAction =
        (body.kind === "auth" && (action === "signInDemo" || action === "signOut")) ||
        (isDemoSession &&
          ((body.kind === "auth" && action === "getUser") || body.kind === "query"));

      if (!isAllowedProdAction) {
        return NextResponse.json(
          { data: null, error: { message: "Local DB API disabled outside Demo Mode." } },
          { status: 403 }
        );
      }

      const existingSid = request.cookies.get(DEMO_SID_COOKIE)?.value;

      if (body.kind === "auth" && action === "signInDemo") {
        const sid = existingSid && sanitizeDemoNamespace(existingSid) ? existingSid : randomUUID();
        const namespace = sanitizeDemoNamespace(sid) ?? "demo-default";
        const result = localSignInDemo(namespace);
        const res = NextResponse.json({ user: result.user, error: result.error });
        if (result.user) {
          res.cookies.set(DEMO_MODE_COOKIE, "1", DEMO_COOKIE_OPTIONS);
          res.cookies.set(DEMO_SID_COOKIE, sid, {
            ...DEMO_COOKIE_OPTIONS,
            httpOnly: true,
          });
        }
        return res;
      }

      if (body.kind === "auth" && action === "signOut") {
        const res = NextResponse.json({ ok: true, error: null });
        res.cookies.set(DEMO_MODE_COOKIE, "", { ...DEMO_COOKIE_OPTIONS, maxAge: 0 });
        res.cookies.set(DEMO_SID_COOKIE, "", { ...DEMO_COOKIE_OPTIONS, httpOnly: true, maxAge: 0 });
        return res;
      }

      const namespace = sanitizeDemoNamespace(existingSid) ?? "demo-shared";

      if (body.kind === "auth" && action === "getUser") {
        const { user } = localSignInDemo(namespace);
        return NextResponse.json({ user, error: null });
      }

      if (body.kind === "query" && body.query) {
        const query = body.query as SerializedQuery;
        const result = executeLocalQuery(query, DEMO_USER_ID, namespace);
        return NextResponse.json(result);
      }

      return NextResponse.json(
        { data: null, error: { message: "Invalid demo request payload." } },
        { status: 400 }
      );
    }

    // Full Local Mode (development / NEXT_PUBLIC_LOCAL_MODE=true)
    const rawCookie = request.cookies.get(LOCAL_SESSION_COOKIE)?.value;

    if (body.kind === "auth") {
      if (action === "getUser") {
        const { user } = resolveLocalUserFromCookie(rawCookie);
        return NextResponse.json({ user, error: null });
      }

      if (action === "signInWithPassword") {
        const result = localSignInWithPassword(
          String(body.email ?? ""),
          String(body.password ?? "")
        );
        const res = NextResponse.json({ user: result.user, error: result.error });
        if (result.sessionCookie) {
          attachSessionCookie(res, result.sessionCookie);
        }
        return res;
      }

      if (action === "signInDemo") {
        const result = localSignInDemo();
        const res = NextResponse.json({ user: result.user, error: result.error });
        if (result.sessionCookie) {
          attachSessionCookie(res, result.sessionCookie);
        }
        res.cookies.set(DEMO_MODE_COOKIE, "1", DEMO_COOKIE_OPTIONS);
        return res;
      }

      if (action === "signUp") {
        const result = localSignUp(
          String(body.email ?? ""),
          String(body.password ?? ""),
          typeof body.fullName === "string" ? body.fullName : undefined
        );
        const res = NextResponse.json({ user: result.user, error: result.error });
        if (result.sessionCookie) {
          attachSessionCookie(res, result.sessionCookie);
        }
        res.cookies.set(DEMO_MODE_COOKIE, "", { ...DEMO_COOKIE_OPTIONS, maxAge: 0 });
        return res;
      }

      if (action === "approveCurrentUser") {
        const { user } = resolveLocalUserFromCookie(rawCookie);
        if (!user) {
          return NextResponse.json({
            approved: false,
            error: { message: "Tidak ada sesi pengguna lokal yang aktif." },
          });
        }
        const result = localApproveUser(user.id);
        const res = NextResponse.json({
          approved: Boolean(result.profile?.is_approved),
          error: result.error,
        });
        if (result.sessionCookie) {
          attachSessionCookie(res, result.sessionCookie);
        }
        return res;
      }

      if (action === "signOut") {
        const res = NextResponse.json({ ok: true, error: null });
        res.cookies.set(LOCAL_SESSION_COOKIE, LOCAL_SIGNED_OUT_VALUE, COOKIE_OPTIONS);
        res.cookies.set(DEMO_MODE_COOKIE, "", { ...DEMO_COOKIE_OPTIONS, maxAge: 0 });
        res.cookies.set(DEMO_SID_COOKIE, "", { ...DEMO_COOKIE_OPTIONS, httpOnly: true, maxAge: 0 });
        return res;
      }

      return NextResponse.json(
        { error: { message: `Unknown auth action: ${action}` } },
        { status: 400 }
      );
    }

    if (body.kind === "query" && body.query) {
      const { user } = resolveLocalUserFromCookie(rawCookie);
      const query = body.query as SerializedQuery;
      const result = executeLocalQuery(query, user?.id ?? null);
      return NextResponse.json(result);
    }

    return NextResponse.json(
      { data: null, error: { message: "Invalid local DB request payload." } },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        data: null,
        error: {
          message: err instanceof Error ? err.message : "Local DB internal error.",
        },
      },
      { status: 500 }
    );
  }
}
