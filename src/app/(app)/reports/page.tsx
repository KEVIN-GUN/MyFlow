import { createClient } from "@/lib/supabase/server";
import { getPaydayPeriodForDate } from "@/lib/finance/cycles";
import { toISODate } from "@/lib/utils";
import { ReportsClient } from "@/components/reports/ReportsClient";
import type { Account, BudgetCycle, BudgetItem, Transaction } from "@/types/database";

export default async function ReportsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("budget_start_day")
    .eq("id", user!.id)
    .single();

  const payday = profile?.budget_start_day ?? 1;
  const currentPeriod = getPaydayPeriodForDate(toISODate(new Date()), payday);

  const [{ data: transactions }, { data: accounts }, { data: budgetItems }, { data: budgetCycles }] =
    await Promise.all([
      supabase
        .from("transactions")
        .select(
          "*, account:accounts!transactions_account_id_fkey(id, name), category:categories(id, name, color, icon)"
        )
        .is("deleted_at", null)
        .order("transaction_date", { ascending: false })
        .limit(1000),
      supabase.from("accounts").select("*").order("created_at"),
      supabase
        .from("budget_items")
        .select("*, category:categories(id, name, color)")
        .eq("cycle_month", currentPeriod.cycleMonth),
      supabase
        .from("budget_cycles")
        .select("*, category:categories(id, name, color)")
        .lte("start_date", currentPeriod.endDate)
        .gte("end_date", currentPeriod.startDate),
    ]);

  return (
    <ReportsClient
      transactions={(transactions as Transaction[]) ?? []}
      accounts={(accounts as Account[]) ?? []}
      currentPeriod={currentPeriod}
      budgetItems={(budgetItems as BudgetItem[]) ?? []}
      budgetCycles={(budgetCycles as BudgetCycle[]) ?? []}
    />
  );
}
