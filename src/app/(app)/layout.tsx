import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import { processDueRecurringSchedules } from "@/lib/recurring/engine";
import type { Profile } from "@/types/database";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_approved) {
    redirect("/auth/pending");
  }

  // Run idempotent auto-recurring engine on session load
  await processDueRecurringSchedules(supabase, user.id);

  return <AppShell profile={profile as Profile}>{children}</AppShell>;
}
