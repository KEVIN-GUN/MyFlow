import { createClient } from "@/lib/supabase/server";
import { getPaydayPeriodByCycleMonth, getPaydayPeriodForDate, prorate14DayBudget } from "@/lib/finance/cycles";
import { toISODate } from "@/lib/utils";
import { BudgetClient } from "@/components/budget/BudgetClient";
import type { BudgetCycle, BudgetItem, Category } from "@/types/database";

export default async function BudgetPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const sp = await searchParams;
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
  const today = toISODate(new Date());
  const currentPeriod = getPaydayPeriodForDate(today, payday);
  const selectedCycleMonth = sp.month || currentPeriod.cycleMonth;
  const period = getPaydayPeriodByCycleMonth(selectedCycleMonth, payday);

  const [{ data: monthlyItems }, { data: cycleItems }, { data: expenses }, { data: categories }] =
    await Promise.all([
      supabase
        .from("budget_items")
        .select("*, category:categories(*)")
        .eq("cycle_month", selectedCycleMonth),
      supabase
        .from("budget_cycles")
        .select("*, category:categories(*)")
        .lte("start_date", period.endDate)
        .gte("end_date", period.startDate),
      supabase
        .from("transactions")
        .select("category_id, amount, transaction_date")
        .eq("type", "expense")
        .is("deleted_at", null)
        .gte("transaction_date", period.startDate)
        .lte("transaction_date", period.endDate),
      supabase.from("categories").select("*").eq("flow_type", "expense").order("name"),
    ]);

  // Also fetch expenses for any 14-day cycle whose range extends outside `period`
  const extraCycles = (cycleItems as BudgetCycle[]) ?? [];
  const monthlyList = (monthlyItems as BudgetItem[]) ?? [];

  const spentByCatPeriod = new Map<string, number>();
  for (const tx of expenses ?? []) {
    if (!tx.category_id) continue;
    spentByCatPeriod.set(
      tx.category_id,
      (spentByCatPeriod.get(tx.category_id) ?? 0) + Number(tx.amount)
    );
  }

  const enrichedMonthly = monthlyList.map((item) => ({
    ...item,
    spent: spentByCatPeriod.get(item.category_id) ?? 0,
  }));

  const enrichedCycles = await Promise.all(
    extraCycles.map(async (cycle) => {
      const { data: cycleTxs } = await supabase
        .from("transactions")
        .select("amount")
        .eq("type", "expense")
        .eq("category_id", cycle.category_id)
        .is("deleted_at", null)
        .gte("transaction_date", cycle.start_date)
        .lte("transaction_date", cycle.end_date);

      const cycleSpent = (cycleTxs ?? []).reduce((s, r) => s + Number(r.amount), 0);
      const proratedLimit = prorate14DayBudget(
        Number(cycle.limit_amount),
        cycle.start_date,
        cycle.end_date,
        period.startDate,
        period.endDate
      );
      return {
        ...cycle,
        spent: cycleSpent,
        proratedLimit,
      };
    })
  );

  return (
    <BudgetClient
      period={period}
      monthlyItems={enrichedMonthly}
      cycleItems={enrichedCycles}
      categories={(categories as Category[]) ?? []}
    />
  );
}
