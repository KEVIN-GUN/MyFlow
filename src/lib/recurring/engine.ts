import type { SupabaseClient } from "@supabase/supabase-js";
import type { RecurringFrequency } from "@/types/database";
import { toISODate } from "@/lib/utils";

export function advanceDueDate(
  currentYMD: string,
  frequency: RecurringFrequency,
  intervalCount: number
): string {
  const [y, m, d] = currentYMD.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));

  switch (frequency) {
    case "daily":
      date.setUTCDate(date.getUTCDate() + intervalCount);
      break;
    case "weekly":
      date.setUTCDate(date.getUTCDate() + intervalCount * 7);
      break;
    case "monthly": {
      const targetMonth = date.getUTCMonth() + intervalCount;
      date.setUTCMonth(targetMonth, 1);
      const maxDay = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)
      ).getUTCDate();
      date.setUTCDate(Math.min(d, maxDay));
      break;
    }
    case "yearly": {
      date.setUTCFullYear(date.getUTCFullYear() + intervalCount, date.getUTCMonth(), 1);
      const maxDay = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)
      ).getUTCDate();
      date.setUTCDate(Math.min(d, maxDay));
      break;
    }
  }

  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
    date.getUTCDate()
  ).padStart(2, "0")}`;
}

/**
 * Idempotently generates transactions for active auto_create recurring schedules
 * whose next_due_date <= today. Caps at 12 occurrences per run for safety.
 */
export async function processDueRecurringSchedules(
  supabase: SupabaseClient,
  userId: string
): Promise<number> {
  const today = toISODate(new Date());

  const { data: schedules, error } = await supabase
    .from("recurring_schedules")
    .select("*")
    .eq("user_id", userId)
    .eq("is_active", true)
    .eq("auto_create", true)
    .lte("next_due_date", today);

  if (error || !schedules || schedules.length === 0) return 0;

  let generatedCount = 0;

  for (const sched of schedules) {
    let due = sched.next_due_date as string;
    let guard = 0;

    while (due <= today && guard < 12) {
      guard += 1;
      if (sched.end_date && due > sched.end_date) {
        await supabase
          .from("recurring_schedules")
          .update({ is_active: false })
          .eq("id", sched.id);
        break;
      }

      const { error: insertErr } = await supabase.from("transactions").insert({
        user_id: userId,
        type: sched.transaction_type,
        transaction_date: due,
        amount: sched.amount,
        account_id: sched.account_id,
        destination_account_id: sched.destination_account_id,
        category_id: sched.category_id,
        merchant: sched.merchant,
        notes: sched.notes || sched.name,
        source: "recurring",
        recurring_schedule_id: sched.id,
      });

      if (!insertErr) {
        generatedCount += 1;
        // Adjust account balance(s)
        await applyTransactionBalanceDelta(
          supabase,
          sched.transaction_type,
          Number(sched.amount),
          sched.account_id,
          sched.destination_account_id
        );
      }

      due = advanceDueDate(due, sched.frequency, sched.interval_count || 1);
      const shouldDisable = Boolean(sched.end_date && due > sched.end_date);

      await supabase
        .from("recurring_schedules")
        .update({
          next_due_date: due,
          last_generated_at: new Date().toISOString(),
          is_active: !shouldDisable,
        })
        .eq("id", sched.id);

      if (shouldDisable) break;
    }
  }

  return generatedCount;
}

export async function applyTransactionBalanceDelta(
  supabase: SupabaseClient,
  type: "expense" | "income" | "transfer" | "balance_adjustment",
  amount: number,
  accountId: string,
  destinationAccountId?: string | null,
  reverse = false
) {
  const factor = reverse ? -1 : 1;

  if (type === "expense") {
    const { data: acc } = await supabase
      .from("accounts")
      .select("current_balance")
      .eq("id", accountId)
      .single();
    if (acc) {
      await supabase
        .from("accounts")
        .update({ current_balance: Number(acc.current_balance) - amount * factor })
        .eq("id", accountId);
    }
  } else if (type === "income") {
    const { data: acc } = await supabase
      .from("accounts")
      .select("current_balance")
      .eq("id", accountId)
      .single();
    if (acc) {
      await supabase
        .from("accounts")
        .update({ current_balance: Number(acc.current_balance) + amount * factor })
        .eq("id", accountId);
    }
  } else if (type === "transfer" && destinationAccountId) {
    const [{ data: src }, { data: dst }] = await Promise.all([
      supabase.from("accounts").select("current_balance").eq("id", accountId).single(),
      supabase.from("accounts").select("current_balance").eq("id", destinationAccountId).single(),
    ]);
    if (src) {
      await supabase
        .from("accounts")
        .update({ current_balance: Number(src.current_balance) - amount * factor })
        .eq("id", accountId);
    }
    if (dst) {
      await supabase
        .from("accounts")
        .update({ current_balance: Number(dst.current_balance) + amount * factor })
        .eq("id", destinationAccountId);
    }
  }
}
