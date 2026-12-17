import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/supabase/queries";
import { AppShell } from "@/components/layout/AppShell";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, profile } = await getAuthContext();

  if (!user) {
    redirect("/auth/login");
  }

  if (!profile || !profile.is_approved) {
    redirect("/auth/pending");
  }

  return <AppShell profile={profile}>{children}</AppShell>;
}
