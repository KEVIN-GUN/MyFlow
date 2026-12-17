import { createClient } from "@/lib/supabase/server";
import { TransactionForm } from "@/components/transactions/TransactionForm";
import type { Account, Category, Transaction } from "@/types/database";

export default async function NewTransactionPage() {
  const supabase = await createClient();

  const [{ data: accounts }, { data: categories }, { data: recent }] = await Promise.all([
    supabase.from("accounts").select("*").order("created_at"),
    supabase.from("categories").select("*").order("name"),
    supabase
      .from("transactions")
      .select("*, account:accounts!transactions_account_id_fkey(id, name)")
      .is("deleted_at", null)
      .in("type", ["expense", "income", "transfer"])
      .order("transaction_date", { ascending: false })
      .limit(20),
  ]);

  return (
    <TransactionForm
      mode="create"
      accounts={(accounts as Account[]) ?? []}
      categories={(categories as Category[]) ?? []}
      recentTransactions={(recent as Transaction[]) ?? []}
    />
  );
}
