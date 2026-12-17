import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEMO_USER_ID, isLocalMode } from "../config";
import { encodeLocalSessionCookie, parseLocalSessionCookie } from "../session";
import { createLocalServerClient } from "../server-client";
import { localApproveUser, localSignInWithPassword, localSignUp } from "../auth-engine";
import { readLocalDb } from "../store";
import type { BudgetCycle, BudgetItem, Transaction } from "@/types/database";

let tempDir = "";

function makeCookieReader(value?: string) {
  return {
    get() {
      return value !== undefined ? { value } : undefined;
    },
  };
}

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "myflow-local-test-"));
  process.env.MYFLOW_LOCAL_DATA_DIR = tempDir;
});

afterEach(() => {
  delete process.env.MYFLOW_LOCAL_DATA_DIR;
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe("Local Mode detection & session cookies", () => {
  it("detects local mode for missing, placeholder, or explicit override env vars", () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const prevLocal = process.env.NEXT_PUBLIC_LOCAL_MODE;

    try {
      delete process.env.NEXT_PUBLIC_LOCAL_MODE;
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      expect(isLocalMode()).toBe(true);

      process.env.NEXT_PUBLIC_SUPABASE_URL = "https://your-project-id.supabase.co";
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "your-supabase-anon-key";
      expect(isLocalMode()).toBe(true);

      process.env.NEXT_PUBLIC_SUPABASE_URL = "https://realproj.supabase.co";
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "real-anon-key";
      expect(isLocalMode()).toBe(false);

      process.env.NEXT_PUBLIC_LOCAL_MODE = "true";
      expect(isLocalMode()).toBe(true);

      process.env.NEXT_PUBLIC_LOCAL_MODE = "false";
      expect(isLocalMode()).toBe(false);
    } finally {
      if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevKey;
      if (prevLocal === undefined) delete process.env.NEXT_PUBLIC_LOCAL_MODE;
      else process.env.NEXT_PUBLIC_LOCAL_MODE = prevLocal;
    }
  });

  it("encodes and parses local session cookies cleanly", () => {
    const encoded = encodeLocalSessionCookie({
      userId: "u-123",
      email: "user@example.com",
      isApproved: false,
    });
    const parsed = parseLocalSessionCookie(encoded);
    expect(parsed.state).toBe("authenticated");
    expect(parsed.session).toEqual({
      userId: "u-123",
      email: "user@example.com",
      isApproved: false,
    });

    expect(parseLocalSessionCookie("signed_out").state).toBe("signed_out");
    expect(parseLocalSessionCookie(undefined).state).toBe("implicit_demo");
  });
});

describe("Local JSON database seed & query engine", () => {
  it("seeds rich Indonesian personal finance data matching all spec targets", () => {
    const db = readLocalDb();
    expect(db.accounts.filter((a) => !a.is_archived)).toHaveLength(4);
    expect(db.accounts.filter((a) => a.is_archived && !a.include_in_net_worth)).toHaveLength(1);
    expect(db.categories).toHaveLength(17);
    expect(db.transactions.length).toBeGreaterThanOrEqual(18);
    expect(db.budget_items).toHaveLength(3);
    expect(db.budget_cycles).toHaveLength(1);
    expect(db.savings_goals).toHaveLength(2);
    expect(db.goal_contributions.length).toBeGreaterThanOrEqual(4);
    expect(db.recurring_schedules.filter((s) => s.is_active)).toHaveLength(1);
    expect(db.recurring_schedules.filter((s) => !s.is_active)).toHaveLength(1);

    // Check transactions span at least 4 distinct YYYY-MM months
    const months = new Set(db.transactions.map((t) => t.transaction_date.slice(0, 7)));
    expect(months.size).toBeGreaterThanOrEqual(4);

    // Check monthly budget health distribution (Normal, ~85% Mendekati batas, >110% Melebihi batas)
    const cycleMonth = db.budget_items[0].cycle_month;
    const pcts = db.budget_items.map((b: BudgetItem) => {
      const spent = db.transactions
        .filter(
          (t: Transaction) =>
            t.type === "expense" &&
            t.category_id === b.category_id &&
            t.transaction_date.startsWith(cycleMonth)
        )
        .reduce((s, t) => s + Number(t.amount), 0);
      return Math.round((spent / Number(b.limit_amount)) * 100);
    });
    expect(pcts.some((p) => p < 80)).toBe(true);
    expect(pcts.some((p) => p >= 80 && p <= 100)).toBe(true);
    expect(pcts.some((p) => p > 110)).toBe(true);

    // Check 14-day cycle has spent expenses inside its window
    const cycle: BudgetCycle = db.budget_cycles[0];
    const cycleSpent = db.transactions
      .filter(
        (t) =>
          t.type === "expense" &&
          t.category_id === cycle.category_id &&
          t.transaction_date >= cycle.start_date &&
          t.transaction_date <= cycle.end_date
      )
      .reduce((s, t) => s + Number(t.amount), 0);
    expect(cycleSpent).toBeGreaterThan(0);
  });

  it("supports relational joins, filters, or, in, not, multi-order, and CRUD persistence", async () => {
    const sb = createLocalServerClient(makeCookieReader());

    // Relational join on transactions
    const { data: txs, error } = await sb
      .from("transactions")
      .select(
        "*, account:accounts!transactions_account_id_fkey(id, name), destination_account:accounts!transactions_destination_account_id_fkey(id, name), category:categories(id, name, icon, color)"
      )
      .is("deleted_at", null)
      .in("type", ["expense", "income", "transfer"])
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(10);

    expect(error).toBeNull();
    const txList = txs as Transaction[];
    expect(txList).toHaveLength(10);
    expect(txList[0].account?.name).toBeTruthy();

    // Transfer destination join + .or() filter
    const accBibitId = "10000000-0000-4000-8000-000000000004";
    const { data: bibitTxs } = await sb
      .from("transactions")
      .select("*, destination_account:accounts!transactions_destination_account_id_fkey(name)")
      .or(`account_id.eq.${accBibitId},destination_account_id.eq.${accBibitId}`);
    expect((bibitTxs as Transaction[]).length).toBeGreaterThan(0);
    const transfer = (bibitTxs as Transaction[]).find((t) => t.type === "transfer");
    expect(transfer?.destination_account?.name).toBe("Bibit Investasi");

    // Linked account join on savings_goals
    const { data: goals } = await sb
      .from("savings_goals")
      .select("*, linked_account:accounts(id, name)");
    expect((goals as { linked_account?: { name: string } }[])[0].linked_account?.name).toBeTruthy();

    // Insert + select().single() + update + soft delete + not(is, null) + hard delete
    const { data: created, error: insErr } = await sb
      .from("transactions")
      .insert({
        user_id: DEMO_USER_ID,
        type: "expense",
        transaction_date: "2026-12-16",
        amount: 55_000,
        account_id: "10000000-0000-4000-8000-000000000001",
        merchant: "Test Kopi",
      })
      .select("id, merchant, amount")
      .single();

    expect(insErr).toBeNull();
    const createdRow = created as { id: string; merchant: string; amount: number };
    expect(createdRow.merchant).toBe("Test Kopi");

    await sb
      .from("transactions")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", createdRow.id);

    const { data: trashed } = await sb
      .from("transactions")
      .select("id")
      .not("deleted_at", "is", null);
    expect((trashed as { id: string }[]).some((r) => r.id === createdRow.id)).toBe(true);

    await sb.from("transactions").delete().eq("id", createdRow.id);
    const { data: gone } = await sb
      .from("transactions")
      .select("id")
      .eq("id", createdRow.id)
      .maybeSingle();
    expect(gone).toBeNull();
  });

  it("handles local auth signUp (unapproved + 17 categories), approval, and login", () => {
    const signUpRes = localSignUp("tester@myflow.local", "secret123", "Budi Santoso");
    expect(signUpRes.error).toBeNull();
    expect(signUpRes.user?.email).toBe("tester@myflow.local");
    expect(signUpRes.sessionCookie?.isApproved).toBe(false);

    const dbAfterSignUp = readLocalDb();
    const newUserCats = dbAfterSignUp.categories.filter((c) => c.user_id === signUpRes.user!.id);
    expect(newUserCats).toHaveLength(17);

    const approved = localApproveUser(signUpRes.user!.id);
    expect(approved.error).toBeNull();
    expect(approved.profile?.is_approved).toBe(true);

    const badLogin = localSignInWithPassword("tester@myflow.local", "wrongpass");
    expect(badLogin.error).not.toBeNull();

    const okLogin = localSignInWithPassword("tester@myflow.local", "secret123");
    expect(okLogin.error).toBeNull();
    expect(okLogin.sessionCookie?.isApproved).toBe(true);
  });
});
