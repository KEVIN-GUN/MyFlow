import { createClient } from "@/lib/supabase/server";
import { TransactionsClient } from "@/components/transactions/TransactionsClient";
import type { Account, Category, Transaction } from "@/types/database";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ account?: string; category?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();

  const [{ data: transactions }, { data: accounts }, { data: categories }] = await Promise.all([
    supabase
      .from("transactions")
      .select(
        "*, account:accounts!transactions_account_id_fkey(id, name, type), destination_account:accounts!transactions_destination_account_id_fkey(id, name, type), category:categories(id, name, icon, color)"
      )
      .is("deleted_at", null)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(300),
    supabase.from("accounts").select("*").order("created_at"),
    supabase.from("categories").select("*").order("name"),
  ]);

  return (
    <TransactionsClient
      initialTransactions={(transactions as Transaction[]) ?? []}
      accounts={(accounts as Account[]) ?? []}
      categories={(categories as Category[]) ?? []}
      initialAccountFilter={sp.account ?? ""}
      initialCategoryFilter={sp.category ?? ""}
    />
  );
}
