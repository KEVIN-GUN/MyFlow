import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TransactionForm } from "@/components/transactions/TransactionForm";
import type { Account, Category, Transaction } from "@/types/database";

export default async function EditTransactionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: tx }, { data: accounts }, { data: categories }] = await Promise.all([
    supabase.from("transactions").select("*").eq("id", id).single(),
    supabase.from("accounts").select("*").order("created_at"),
    supabase.from("categories").select("*").order("name"),
  ]);

  if (!tx) {
    notFound();
  }

  return (
    <TransactionForm
      mode="edit"
      accounts={(accounts as Account[]) ?? []}
      categories={(categories as Category[]) ?? []}
      initialTransaction={tx as Transaction}
    />
  );
}
