"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { advanceDueDate, applyTransactionBalanceDelta } from "@/lib/recurring/engine";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatDateID, formatIDR, toISODate } from "@/lib/utils";
import type { RecurringSchedule } from "@/types/database";

const FREQ_LABELS: Record<string, string> = {
  daily: "Setiap hari",
  weekly: "Setiap minggu",
  monthly: "Setiap bulan",
  yearly: "Setiap tahun",
};

export default function RecurringPage() {
  const router = useRouter();
  const [schedules, setSchedules] = useState<RecurringSchedule[]>([]);
  const [tab, setTab] = useState<"active" | "paused">("active");
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<RecurringSchedule | null>(null);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data } = await supabase
        .from("recurring_schedules")
        .select(
          "*, account:accounts!recurring_schedules_account_id_fkey(id, name), category:categories(id, name)"
        )
        .order("next_due_date", { ascending: true });
      setSchedules((data as RecurringSchedule[]) ?? []);
      setLoading(false);
    }
    load();
  }, []);

  const activeList = schedules.filter((s) => s.is_active);
  const pausedList = schedules.filter((s) => !s.is_active);
  const visible = tab === "active" ? activeList : pausedList;

  const monthlyEstimate = activeList
    .filter((s) => s.transaction_type === "expense" && s.frequency === "monthly")
    .reduce((sum, s) => sum + Number(s.amount), 0);

  async function handleToggleActive(sched: RecurringSchedule) {
    const supabase = createClient();
    const next = !sched.is_active;
    const { error } = await supabase
      .from("recurring_schedules")
      .update({ is_active: next })
      .eq("id", sched.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSchedules((prev) =>
      prev.map((s) => (s.id === sched.id ? { ...s, is_active: next } : s))
    );
    toast.success(next ? "Jadwal diaktifkan." : "Jadwal dijeda.");
  }

  async function handleRunNow(sched: RecurringSchedule) {
    const supabase = createClient();
    const today = toISODate(new Date());

    const { error } = await supabase.from("transactions").insert({
      user_id: sched.user_id,
      type: sched.transaction_type,
      transaction_date: today,
      amount: sched.amount,
      account_id: sched.account_id,
      destination_account_id: sched.destination_account_id,
      category_id: sched.category_id,
      merchant: sched.merchant,
      notes: sched.notes || sched.name,
      source: "recurring",
      recurring_schedule_id: sched.id,
    });

    if (error) {
      toast.error("Gagal mencatat (mungkin sudah tercatat untuk tanggal hari ini).");
      return;
    }

    await applyTransactionBalanceDelta(
      supabase,
      sched.transaction_type,
      Number(sched.amount),
      sched.account_id,
      sched.destination_account_id
    );

    const nextDue = advanceDueDate(sched.next_due_date, sched.frequency, sched.interval_count || 1);
    await supabase
      .from("recurring_schedules")
      .update({ next_due_date: nextDue, last_generated_at: new Date().toISOString() })
      .eq("id", sched.id);

    setSchedules((prev) =>
      prev.map((s) => (s.id === sched.id ? { ...s, next_due_date: nextDue } : s))
    );
    toast.success(`"${sched.name}" dicatat ke buku kas.`);
    router.refresh();
  }

  async function handleDeleteConfirmed() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const supabase = createClient();
    const { error } = await supabase.from("recurring_schedules").delete().eq("id", target.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSchedules((prev) => prev.filter((s) => s.id !== target.id));
    toast.success("Jadwal berulang dihapus.");
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
            Transaksi Berulang
          </h1>
          <p className="mt-0.5 text-sm text-[var(--foreground-muted)]">
            Jadwal otomatis yang mencatat transaksi rutin sesuai tanggal jatuh tempo.
          </p>
        </div>
        <Link
          href="/transactions/new"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)]"
        >
          <Plus className="h-4 w-4" />
          Buat Baru
        </Link>
      </div>

      <section className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5">
        <p className="text-xs font-medium text-[var(--foreground-subtle)]">
          Estimasi Beban Rutin Bulanan Aktif
        </p>
        <p className="mt-1 font-display text-3xl font-semibold tabular-nums">
          {formatIDR(monthlyEstimate)}
        </p>
        <div className="mt-1.5 flex items-center gap-2 text-xs text-[var(--foreground-muted)]">
          <span>{activeList.length} jadwal aktif</span>
          <span
            aria-hidden="true"
            className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
          />
          <span>{pausedList.length} dijeda</span>
        </div>
      </section>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("active")}
          className={`h-9 rounded-xl px-4 text-xs font-semibold ${
            tab === "active"
              ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
              : "bg-[var(--surface-card)] border border-[var(--border)] text-[var(--foreground-muted)]"
          }`}
        >
          Aktif ({activeList.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("paused")}
          className={`h-9 rounded-xl px-4 text-xs font-semibold ${
            tab === "paused"
              ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
              : "bg-[var(--surface-card)] border border-[var(--border)] text-[var(--foreground-muted)]"
          }`}
        >
          Dijeda ({pausedList.length})
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-[var(--foreground-muted)]">Memuat jadwal...</p>
      ) : visible.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-card)] p-8 text-center">
          <p className="font-display text-base font-semibold">
            {tab === "active" ? "Belum ada jadwal aktif" : "Tidak ada jadwal dijeda"}
          </p>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Aktifkan opsi transaksi berulang saat mencatat transaksi baru.
          </p>
        </section>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {visible.map((sched) => (
            <article
              key={sched.id}
              className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold">{sched.name}</h2>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--foreground-subtle)]">
                      <span>{sched.category?.name ?? "Transfer"}</span>
                      {sched.account?.name && (
                        <>
                          <span
                            aria-hidden="true"
                            className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                          />
                          <span>{sched.account.name}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      sched.is_active
                        ? "bg-[var(--income-soft)] text-[var(--income)]"
                        : "bg-[var(--surface-subtle)] text-[var(--foreground-subtle)]"
                    }`}
                  >
                    {sched.is_active ? "Aktif" : "Dijeda"}
                  </span>
                </div>

                <p
                  className={`mt-3 font-display text-xl font-bold tabular-nums ${
                    sched.transaction_type === "expense"
                      ? "text-[var(--expense)]"
                      : sched.transaction_type === "income"
                        ? "text-[var(--income)]"
                        : ""
                  }`}
                >
                  {sched.transaction_type === "expense"
                    ? "-"
                    : sched.transaction_type === "income"
                      ? "+"
                      : ""}
                  {formatIDR(Number(sched.amount))}
                </p>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--foreground-muted)]">
                  <span>
                    {FREQ_LABELS[sched.frequency]} (tiap {sched.interval_count})
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                  />
                  <span>
                    Jatuh tempo: <strong>{formatDateID(sched.next_due_date)}</strong>
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={sched.is_active}
                    onChange={() => handleToggleActive(sched)}
                    className="h-4 w-4 rounded accent-[var(--primary)]"
                  />
                  <span>Aktif</span>
                </label>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRunNow(sched)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--primary-soft)] px-2.5 text-xs font-semibold text-[var(--primary)] hover:opacity-85"
                  >
                    <Play className="h-3 w-3" />
                    Catat Sekarang
                  </button>
                  <Link
                    href={`/recurring/${sched.id}/edit`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]"
                    aria-label="Edit jadwal"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(sched)}
                    aria-label="Hapus jadwal"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--expense)] hover:bg-[var(--expense-soft)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Hapus jadwal "${deleteTarget?.name}"?`}
        description="Transaksi yang sudah tercatat sebelumnya tidak akan dihapus, hanya jadwal berulangnya saja."
        confirmLabel="Hapus jadwal"
        destructive
        onConfirm={handleDeleteConfirmed}
      />
    </div>
  );
}
