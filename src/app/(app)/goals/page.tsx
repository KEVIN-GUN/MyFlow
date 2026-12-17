"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PiggyBank, Plus, Target } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateID, formatIDR } from "@/lib/utils";
import type { GoalContribution, GoalStatus, SavingsGoal } from "@/types/database";

interface GoalWithSum extends SavingsGoal {
  collected: number;
}

export default function GoalsPage() {
  const [goals, setGoals] = useState<GoalWithSum[]>([]);
  const [tab, setTab] = useState<GoalStatus>("active");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const [{ data: goalRows }, { data: contribs }] = await Promise.all([
        supabase
          .from("savings_goals")
          .select("*, linked_account:accounts(id, name)")
          .order("created_at", { ascending: false }),
        supabase.from("goal_contributions").select("goal_id, amount"),
      ]);

      const sumMap = new Map<string, number>();
      for (const c of (contribs as GoalContribution[]) ?? []) {
        sumMap.set(c.goal_id, (sumMap.get(c.goal_id) ?? 0) + Number(c.amount));
      }

      setGoals(
        ((goalRows as SavingsGoal[]) ?? []).map((g) => ({
          ...g,
          collected: sumMap.get(g.id) ?? 0,
        }))
      );
      setLoading(false);
    }
    load();
  }, []);

  const activeGoals = goals.filter((g) => g.status === "active");
  const achievedGoals = goals.filter((g) => g.status === "achieved");
  const archivedGoals = goals.filter((g) => g.status === "archived");
  const visible =
    tab === "active" ? activeGoals : tab === "achieved" ? achievedGoals : archivedGoals;

  const totalTarget = activeGoals.reduce((s, g) => s + Number(g.target_amount), 0);
  const totalCollected = activeGoals.reduce((s, g) => s + g.collected, 0);
  const totalPct = totalTarget > 0 ? Math.round((totalCollected / totalTarget) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
            Target Tabungan
          </h1>
          <p className="mt-0.5 text-sm text-[var(--foreground-muted)]">
            Lacak progres dana darurat, liburan, dan rencana finansial lainnya.
          </p>
        </div>
        <Link
          href="/goals/new"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
        >
          <Plus className="h-4 w-4" />
          Tambah Target
        </Link>
      </div>

      {/* Active Summary */}
      <section className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-[var(--foreground-subtle)]">
            Akumulasi Target Aktif
          </p>
          <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--primary)]">
            {totalPct}% Tercapai
          </span>
        </div>
        <p className="mt-2 font-display text-2xl font-bold tabular-nums">
          {formatIDR(totalCollected)}{" "}
          <span className="text-sm font-normal text-[var(--foreground-muted)]">
            dari {formatIDR(totalTarget)}
          </span>
        </p>
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div
            className="h-full rounded-full bg-[var(--primary)]"
            style={{ width: `${Math.min(100, totalPct)}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-[var(--foreground-muted)]">
          {activeGoals.length} target berjalan
        </p>
      </section>

      {/* Tabs */}
      <div className="flex gap-2">
        {(
          [
            { id: "active", label: `Aktif (${activeGoals.length})` },
            { id: "achieved", label: `Tercapai (${achievedGoals.length})` },
            { id: "archived", label: `Arsip (${archivedGoals.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`h-9 rounded-xl px-4 text-xs font-semibold ${
              tab === t.id
                ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                : "border border-[var(--border)] bg-[var(--surface-card)] text-[var(--foreground-muted)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[var(--foreground-muted)]">Memuat target tabungan...</p>
      ) : visible.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-card)] p-8 text-center">
          <PiggyBank className="mx-auto h-8 w-8 text-[var(--foreground-subtle)]" />
          <p className="mt-2 font-display text-base font-semibold">
            Belum ada target tabungan
          </p>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Buat target pertamamu untuk melacak progres menabung.
          </p>
          <Link
            href="/goals/new"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)]"
          >
            <Plus className="h-4 w-4" />
            Tambah Target
          </Link>
        </section>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {visible.map((g) => {
            const target = Number(g.target_amount);
            const pct = target > 0 ? Math.round((g.collected / target) * 100) : 0;
            const rem = Math.max(0, target - g.collected);

            return (
              <article
                key={g.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/goals/${g.id}`} className="group flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                        <Target className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="font-display text-base font-bold group-hover:text-[var(--primary)]">
                          {g.name}
                        </h2>
                        <p className="text-xs text-[var(--foreground-subtle)]">
                          {g.linked_account?.name ?? "Tanpa rekening penanda"}
                        </p>
                      </div>
                    </Link>
                    <span className="text-sm font-bold tabular-nums text-[var(--primary)]">
                      {pct}%
                    </span>
                  </div>

                  <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--primary)]"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>

                  <div className="mt-3 flex items-baseline justify-between text-xs text-[var(--foreground-muted)]">
                    <span className="tabular-nums font-medium">
                      Terkumpul {formatIDR(g.collected)}
                    </span>
                    <span className="tabular-nums">Target {formatIDR(target)}</span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--foreground-subtle)]">
                    <span>Sisa {formatIDR(rem)}</span>
                    {g.target_date && (
                      <>
                        <span
                          aria-hidden="true"
                          className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                        />
                        <span>{formatDateID(g.target_date)}</span>
                      </>
                    )}
                  </div>
                  <Link
                    href={`/goals/${g.id}/contribute`}
                    className="inline-flex h-8 items-center rounded-lg bg-[var(--primary-soft)] px-3 text-xs font-semibold text-[var(--primary)] hover:opacity-85"
                  >
                    Nabung
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
