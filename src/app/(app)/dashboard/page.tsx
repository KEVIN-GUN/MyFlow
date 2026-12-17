import { createClient } from "@/lib/supabase/server";
import { getPaydayPeriodForDate, prorate14DayBudget } from "@/lib/finance/cycles";
import { toISODate } from "@/lib/utils";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import type { Account, BudgetCycle, BudgetItem, Transaction } from "@/types/database";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("budget_start_day, hide_balance")
    .eq("id", user!.id)
    .single();

  const payday = profile?.budget_start_day ?? 1;
  const today = toISODate(new Date());
  const period = getPaydayPeriodForDate(today, payday);

  const [
    { data: accounts },
    { data: periodTxs },
    { data: recentTxs },
    { data: monthlyBudgets },
    { data: cycleBudgets },
  ] = await Promise.all([
    supabase.from("accounts").select("*").order("created_at", { ascending: true }),
    supabase
      .from("transactions")
      .select("type, amount, category_id")
      .is("deleted_at", null)
      .gte("transaction_date", period.startDate)
      .lte("transaction_date", period.endDate),
    supabase
      .from("transactions")
      .select(
        "*, account:accounts!transactions_account_id_fkey(id, name), destination_account:accounts!transactions_destination_account_id_fkey(id, name), category:categories(id, name, icon, color)"
      )
      .is("deleted_at", null)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("budget_items")
      .select("limit_amount, category_id")
      .eq("cycle_month", period.cycleMonth),
    supabase
      .from("budget_cycles")
      .select("limit_amount, start_date, end_date, category_id")
      .lte("start_date", period.endDate)
      .gte("end_date", period.startDate),
  ]);

  const allAccounts = (accounts as Account[]) ?? [];
  const totalNetWorth = allAccounts
    .filter((a) => a.include_in_net_worth)
    .reduce((s, a) => s + Number(a.current_balance), 0);

  let periodIncome = 0;
  let periodExpense = 0;
  const spentByCategory = new Map<string, number>();

  for (const tx of periodTxs ?? []) {
    if (tx.type === "income") periodIncome += Number(tx.amount);
    if (tx.type === "expense") {
      periodExpense += Number(tx.amount);
      if (tx.category_id) {
        spentByCategory.set(
          tx.category_id,
          (spentByCategory.get(tx.category_id) ?? 0) + Number(tx.amount)
        );
      }
    }
  }

  const budgetedCategoryIds = new Set<string>();
  let totalBudgetLimit = 0;
  for (const b of (monthlyBudgets as BudgetItem[]) ?? []) {
    totalBudgetLimit += Number(b.limit_amount);
    budgetedCategoryIds.add(b.category_id);
  }
  for (const c of (cycleBudgets as BudgetCycle[]) ?? []) {
    totalBudgetLimit += prorate14DayBudget(
      Number(c.limit_amount),
      c.start_date,
      c.end_date,
      period.startDate,
      period.endDate
    );
    budgetedCategoryIds.add(c.category_id);
  }

  let totalBudgetSpent = 0;
  for (const catId of budgetedCategoryIds) {
    totalBudgetSpent += spentByCategory.get(catId) ?? 0;
  }

  return (
    <DashboardClient
      userId={user!.id}
      initialHideBalance={profile?.hide_balance ?? false}
      totalNetWorth={totalNetWorth}
      periodIncome={periodIncome}
      periodExpense={periodExpense}
      periodStart={period.startDate}
      periodEnd={period.endDate}
      budgetLimit={totalBudgetLimit}
      budgetSpent={totalBudgetSpent}
      activeAccounts={allAccounts.filter((a) => !a.is_archived)}
      recentTransactions={(recentTxs as Transaction[]) ?? []}
    />
  );
}
