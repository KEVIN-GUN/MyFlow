import { createClient } from "@/lib/supabase/server";
import { AccountsClient } from "@/components/accounts/AccountsClient";
import type { Account } from "@/types/database";

export default async function AccountsPage() {
  const supabase = await createClient();
  const { data: accounts } = await supabase
    .from("accounts")
    .select("*")
    .order("created_at", { ascending: true });

  return <AccountsClient initialAccounts={(accounts as Account[]) ?? []} />;
}
