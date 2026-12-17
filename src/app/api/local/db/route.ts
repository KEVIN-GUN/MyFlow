import { NextResponse, type NextRequest } from "next/server";
import {
  isLocalMode,
  LOCAL_SESSION_COOKIE,
  LOCAL_SIGNED_OUT_VALUE,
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

function attachSessionCookie(res: NextResponse, session: LocalSessionCookie) {
  res.cookies.set(LOCAL_SESSION_COOKIE, encodeLocalSessionCookie(session), COOKIE_OPTIONS);
}

export async function POST(request: NextRequest) {
  if (!isLocalMode()) {
    return NextResponse.json(
      { data: null, error: { message: "Local DB API disabled when Supabase mode is active." } },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const rawCookie = request.cookies.get(LOCAL_SESSION_COOKIE)?.value;

    if (body.kind === "auth") {
      const action = String(body.action ?? "");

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
