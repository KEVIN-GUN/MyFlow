"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatDateID, formatIDR } from "@/lib/utils";
import type { GoalContribution, SavingsGoal } from "@/types/database";

export default function GoalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [goal, setGoal] = useState<SavingsGoal | null>(null);
  const [contribs, setContribs] = useState<GoalContribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteGoalOpen, setDeleteGoalOpen] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const [{ data: g }, { data: c }] = await Promise.all([
        supabase
          .from("savings_goals")
          .select("*, linked_account:accounts(id, name)")
          .eq("id", id)
          .single(),
        supabase
          .from("goal_contributions")
          .select("*")
          .eq("goal_id", id)
          .order("contributed_at", { ascending: false }),
      ]);
      setGoal((g as SavingsGoal) ?? null);
      setContribs((c as GoalContribution[]) ?? []);
      setLoading(false);
    }
    load();
  }, [id]);

  async function handleDeleteContribution(contribId: string) {
    const supabase = createClient();
    const { error } = await supabase.from("goal_contributions").delete().eq("id", contribId);
    if (error) {
      toast.error(error.message);
      return;
    }
    setContribs((prev) => prev.filter((c) => c.id !== contribId));
    toast.success("Kontribusi dihapus.");
  }

  async function handleDeleteGoal() {
    const supabase = createClient();
    const { error } = await supabase.from("savings_goals").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Target tabungan dihapus.");
    router.push("/goals");
    router.refresh();
  }

  if (loading) return <p className="text-sm text-[var(--foreground-muted)]">Memuat detail target...</p>;
  if (!goal) return <p className="text-sm text-[var(--expense)]">Target tidak ditemukan.</p>;

  const collected = contribs.reduce((s, c) => s + Number(c.amount), 0);
  const target = Number(goal.target_amount);
  const pct = target > 0 ? Math.round((collected / target) * 100) : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/goals"
            aria-label="Kembali"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-card)]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-display text-2xl font-bold">{goal.name}</h1>
            <p className="text-xs text-[var(--foreground-subtle)]">
              {goal.linked_account?.name ?? "Tanpa rekening penanda"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/goals/${goal.id}/edit`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-3 text-xs font-medium hover:bg-[var(--surface-subtle)]"
          >
            <Pencil className="h-3.5 w-3.5" />
            Ubah
          </Link>
          <button
            type="button"
            onClick={() => setDeleteGoalOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--expense)] hover:bg-[var(--expense-soft)]"
            aria-label="Hapus target"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6">
        <div className="flex items-baseline justify-between">
          <div>
            <p className="text-xs text-[var(--foreground-subtle)]">Terkumpul Saat Ini</p>
            <p className="mt-1 font-display text-3xl font-bold tabular-nums">
              {formatIDR(collected)}
            </p>
          </div>
          <span className="rounded-full bg-[var(--primary-soft)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
            {pct}%
          </span>
        </div>

        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div
            className="h-full rounded-full bg-[var(--primary)]"
            style={{ width: `${Math.min(100, pct)}%` }}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-[var(--foreground-subtle)]">Target</p>
            <p className="font-semibold tabular-nums">{formatIDR(target)}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--foreground-subtle)]">Sisa Target</p>
            <p className="font-semibold tabular-nums">{formatIDR(Math.max(0, target - collected))}</p>
          </div>
          {goal.target_date && (
            <div>
              <p className="text-xs text-[var(--foreground-subtle)]">Batas Waktu</p>
              <p className="font-semibold">{formatDateID(goal.target_date)}</p>
            </div>
          )}
        </div>

        <Link
          href={`/goals/${goal.id}/contribute`}
          className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
        >
          <Plus className="h-4 w-4" />
          Tambah Kontribusi
        </Link>
      </section>

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)]">
        <div className="border-b border-[var(--border)] px-5 py-3.5">
          <h2 className="font-display text-base font-bold">Riwayat Kontribusi</h2>
        </div>

        {contribs.length === 0 ? (
          <p className="p-6 text-center text-sm text-[var(--foreground-muted)]">
            Belum ada kontribusi yang dicatat.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {contribs.map((c) => (
              <div key={c.id} className="flex items-center justify-between px-5 py-3.5">
                <div>
                  <p className="text-sm font-medium">{c.notes || "Kontribusi tabungan"}</p>
                  <p className="text-xs text-[var(--foreground-subtle)]">
                    {formatDateID(c.contributed_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums text-[var(--income)]">
                    +{formatIDR(Number(c.amount))}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteContribution(c.id)}
                    aria-label="Hapus kontribusi"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--expense)] hover:bg-[var(--expense-soft)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={deleteGoalOpen}
        onOpenChange={setDeleteGoalOpen}
        title={`Hapus target "${goal.name}"?`}
        description="Target dan seluruh riwayat kontribusinya akan dihapus permanen. Saldo rekening tidak terpengaruh."
        confirmLabel="Hapus target"
        destructive
        onConfirm={handleDeleteGoal}
      />
    </div>
  );
}
