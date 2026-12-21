import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { DEMO_MODE_COOKIE, DEMO_SID_COOKIE } from "@/lib/local/config";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  const clearDemo = (res: NextResponse) => {
    res.cookies.set(DEMO_MODE_COOKIE, "", { path: "/", maxAge: 0 });
    res.cookies.set(DEMO_SID_COOKIE, "", { path: "/", httpOnly: true, maxAge: 0 });
    return res;
  };

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("is_approved")
          .eq("id", user.id)
          .maybeSingle();

        if (profile?.is_approved) {
          return clearDemo(NextResponse.redirect(`${origin}/dashboard`));
        }
        return clearDemo(NextResponse.redirect(`${origin}/auth/pending`));
      }
    }
  }

  return NextResponse.redirect(`${origin}/auth/login?error=oauth_failed`);
}
