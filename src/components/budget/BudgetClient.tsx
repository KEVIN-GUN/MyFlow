"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { shiftCycleMonth, type PaydayPeriod } from "@/lib/finance/cycles";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { formatDateID, formatIDR, toISODate } from "@/lib/utils";
import type { BudgetCycle, BudgetItem, Category } from "@/types/database";

interface EnrichedMonthly extends BudgetItem {
  spent: number;
}
interface EnrichedCycle extends BudgetCycle {
  spent: number;
  proratedLimit: number;
}

export function BudgetClient({
  period,
  monthlyItems: initialMonthly,
  cycleItems: initialCycles,
}: {
  period: PaydayPeriod;
  monthlyItems: EnrichedMonthly[];
  cycleItems: EnrichedCycle[];
  categories: Category[];
}) {
  const router = useRouter();
  const [monthlyItems, setMonthlyItems] = useState(initialMonthly);
  const [cycleItems, setCycleItems] = useState(initialCycles);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "monthly" | "cycle";
    id: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    setMonthlyItems(initialMonthly);
    setCycleItems(initialCycles);
  }, [initialMonthly, initialCycles]);

  useEffect(() => {
    if (!openMenuId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-budget-menu]")) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [openMenuId]);

  const totalBudget =
    monthlyItems.reduce((s, i) => s + Number(i.limit_amount), 0) +
    cycleItems.reduce((s, c) => s + c.proratedLimit, 0);

  const totalSpent =
    monthlyItems.reduce((s, i) => s + i.spent, 0) +
    cycleItems.reduce((s, c) => s + c.spent, 0);

  const totalRemaining = totalBudget - totalSpent;
  const pct = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;
  const totalRatio = Math.min(1, Math.max(0, pct / 100));

  const today = toISODate(new Date());
  const daysLeft =
    today <= period.endDate
      ? Math.max(
          0,
          Math.floor(
            (Date.parse(`${period.endDate}T00:00:00Z`) -
              Date.parse(`${today}T00:00:00Z`)) /
              86_400_000
          ) + 1
        )
      : 0;

  async function handleDeleteConfirmed() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    const supabase = createClient();
    const table = target.kind === "monthly" ? "budget_items" : "budget_cycles";
    const { error } = await supabase.from(table).delete().eq("id", target.id);
    if (error) {
      toast.error(error.message);
      return;
    }

    if (target.kind === "monthly") {
      setMonthlyItems((prev) => prev.filter((x) => x.id !== target.id));
    } else {
      setCycleItems((prev) => prev.filter((x) => x.id !== target.id));
    }
    toast.success("Anggaran berhasil dihapus.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div
        className="mf-enter flex flex-wrap items-center justify-between gap-3"
        style={{ "--stagger": 0 } as React.CSSProperties}
      >
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
            Anggaran
          </h1>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Kendalikan batas pengeluaran bulanan dan siklus 14 hari.
          </p>
        </div>

        <Link
          href="/goals"
          className="mf-card inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-3.5 text-xs font-medium text-[var(--primary)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
        >
          <span>Target Tabungan</span>
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
        </Link>
      </div>

      {/* Period Stepper */}
      <div
        className="mf-card mf-enter flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] px-4 py-3"
        style={{ "--stagger": 1 } as React.CSSProperties}
      >
        <Link
          href={`/budget?month=${shiftCycleMonth(period.cycleMonth, -1)}`}
          aria-label="Periode sebelumnya"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--foreground-muted)] transition-[background-color,color,transform] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] active:scale-95"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
        </Link>
        <div className="text-center">
          <p className="font-display text-base font-semibold tabular-nums">
            {period.cycleMonth}
          </p>
          <p className="text-xs text-[var(--foreground-subtle)]">
            {formatDateID(period.startDate)} – {formatDateID(period.endDate)}
          </p>
        </div>
        <Link
          href={`/budget?month=${shiftCycleMonth(period.cycleMonth, 1)}`}
          aria-label="Periode berikutnya"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--foreground-muted)] transition-[background-color,color,transform] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] active:scale-95"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
        </Link>
      </div>

      {/* Summary Card */}
      <section
        className="mf-card mf-enter relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 sm:p-6 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-[var(--primary)]"
        style={{ "--stagger": 2 } as React.CSSProperties}
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[var(--foreground-subtle)]">
              Total Anggaran Periode Ini
            </p>
            <p className="mt-1.5 font-display text-3xl font-semibold tracking-[-0.025em]">
              <RollingNumber value={totalBudget} format="idr-decimal" />
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs font-medium text-[var(--foreground-subtle)]">
              Sisa Tersedia
            </p>
            <p
              className={`mt-1.5 font-display text-xl font-semibold tracking-[-0.02em] ${
                totalRemaining < 0
                  ? "text-[var(--expense)]"
                  : "text-[var(--income)]"
              }`}
            >
              <RollingNumber value={totalRemaining} format="idr-decimal" />
            </p>
          </div>
        </div>

        <div
          role="progressbar"
          aria-valuenow={Math.min(100, pct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Pemakaian total anggaran"
          className="mt-5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]"
        >
          <div
            className={`mf-progress-bar h-full w-full rounded-full ${
              pct > 100
                ? "bg-[var(--expense)]"
                : pct >= 80
                  ? "bg-[var(--warning)]"
                  : "bg-[var(--income)]"
            }`}
            style={{ transform: `scaleX(${totalRatio})` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--foreground-muted)]">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <span>Terpakai</span>
            <RollingNumber
              value={totalSpent}
              format="idr"
              className="font-semibold text-[var(--foreground)]"
            />
            <span className="inline-flex items-center">
              (<RollingNumber value={pct} format="percent" />)
            </span>
          </span>
          <span>Tersisa {daysLeft} hari pada periode ini</span>
        </div>

        {cycleItems.length > 0 && (
          <p className="mt-4 border-t border-[var(--border)] pt-3 text-xs text-[var(--foreground-muted)]">
            Alokasi 14 hari pada ringkasan dihitung proporsional berdasarkan hari
            aktif dalam periode ini.
          </p>
        )}
      </section>

      <div
        className="mf-enter flex items-center justify-between gap-3"
        style={{ "--stagger": 3 } as React.CSSProperties}
      >
        <h2 className="font-display text-lg font-semibold tracking-[-0.01em]">
          Batas Pengeluaran Kategori ({monthlyItems.length + cycleItems.length}{" "}
          Pos)
        </h2>
        <Link
          href={`/budget/items/new?month=${period.cycleMonth}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-xs font-medium text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--primary-hover)] active:scale-[0.98]"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          Tambah Anggaran
        </Link>
      </div>

      {monthlyItems.length === 0 && cycleItems.length === 0 ? (
        <section className="mf-card rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-card)] p-8 text-center">
          <p className="font-display text-base font-semibold">
            Belum ada anggaran
          </p>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Tambahkan batas pengeluaran per kategori agar arus kas lebih
            terkontrol.
          </p>
          <Link
            href={`/budget/items/new?month=${period.cycleMonth}`}
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-medium text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--primary-hover)] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            Tambah Anggaran
          </Link>
        </section>
      ) : (
        <div
          className="mf-enter grid gap-4 sm:grid-cols-2"
          style={{ "--stagger": 4 } as React.CSSProperties}
        >
          {/* Monthly Budget Cards */}
          {monthlyItems.map((item) => {
            const limit = Number(item.limit_amount);
            const itemPct = limit > 0 ? Math.round((item.spent / limit) * 100) : 0;
            const itemRatio = Math.min(1, Math.max(0, itemPct / 100));
            const rem = limit - item.spent;
            const isOver = itemPct > 100;
            const isWarn = !isOver && itemPct >= 80;

            return (
              <article
                key={item.id}
                className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-base font-semibold">
                      {item.category?.name ?? "Kategori"}
                    </h3>
                    <div className="mt-1 flex items-center gap-2 text-xs text-[var(--foreground-subtle)]">
                      <span>Bulanan</span>
                      <span
                        aria-hidden="true"
                        className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                      />
                      <Link
                        href={`/transactions?category=${item.category_id}`}
                        className="font-medium text-[var(--primary)] hover:underline"
                      >
                        Lihat riwayat
                      </Link>
                    </div>
                  </div>

                  <div className="relative" data-budget-menu>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuId((c) => (c === item.id ? null : item.id))
                      }
                      aria-label="Aksi anggaran"
                      aria-expanded={openMenuId === item.id}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--foreground-subtle)] transition-[background-color,color] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                    >
                      <MoreVertical className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    {openMenuId === item.id && (
                      <div className="mf-popover mf-float absolute right-0 z-20 mt-1 w-36 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-1.5">
                        <Link
                          href={`/budget/items/${item.id}/edit?month=${period.cycleMonth}`}
                          className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--foreground)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Edit
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setDeleteTarget({
                              kind: "monthly",
                              id: item.id,
                              name: item.category?.name ?? "Anggaran",
                            });
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--expense)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--expense-soft)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-baseline justify-between text-sm">
                  <span className="font-semibold tabular-nums">
                    {formatIDR(item.spent)} terpakai
                  </span>
                  <span className="text-xs tabular-nums text-[var(--foreground-subtle)]">
                    Batas {formatIDR(limit)}
                  </span>
                </div>

                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                  <div
                    className={`mf-progress-bar h-full w-full rounded-full ${
                      isOver
                        ? "bg-[var(--expense)]"
                        : isWarn
                          ? "bg-[var(--warning)]"
                          : "bg-[var(--income)]"
                    }`}
                    style={{ transform: `scaleX(${itemRatio})` }}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between text-xs">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      isOver
                        ? "text-[var(--expense)]"
                        : isWarn
                          ? "text-[var(--warning)]"
                          : "text-[var(--income)]"
                    }`}
                  >
                    {isOver ? (
                      <>
                        <AlertCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Melebihi batas ({itemPct}%)
                      </>
                    ) : isWarn ? (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Mendekati batas ({itemPct}%)
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Normal ({itemPct}%)
                      </>
                    )}
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      rem < 0
                        ? "text-[var(--expense)]"
                        : "text-[var(--foreground-muted)]"
                    }`}
                  >
                    Sisa {formatIDR(rem)}
                  </span>
                </div>
              </article>
            );
          })}

          {/* 14-Day Cycle Cards */}
          {cycleItems.map((cycle) => {
            const limit = Number(cycle.limit_amount);
            const cPct = limit > 0 ? Math.round((cycle.spent / limit) * 100) : 0;
            const cRatio = Math.min(1, Math.max(0, cPct / 100));
            const rem = limit - cycle.spent;
            const isOver = cPct > 100;
            const isWarn = !isOver && cPct >= 80;

            return (
              <article
                key={cycle.id}
                className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-base font-semibold">
                      {cycle.category?.name ?? "Kategori"}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--foreground-subtle)]">
                      <span>Setiap 14 hari</span>
                      <span
                        aria-hidden="true"
                        className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                      />
                      <span>
                        {formatDateID(cycle.start_date)} –{" "}
                        {formatDateID(cycle.end_date)}
                      </span>
                    </div>
                  </div>

                  <div className="relative" data-budget-menu>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuId((c) => (c === cycle.id ? null : cycle.id))
                      }
                      aria-label="Aksi anggaran 14 hari"
                      aria-expanded={openMenuId === cycle.id}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--foreground-subtle)] transition-[background-color,color] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                    >
                      <MoreVertical className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    {openMenuId === cycle.id && (
                      <div className="mf-popover mf-float absolute right-0 z-20 mt-1 w-36 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-1.5">
                        <Link
                          href={`/budget/cycles/${cycle.id}/edit?month=${period.cycleMonth}`}
                          className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--foreground)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Edit
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setDeleteTarget({
                              kind: "cycle",
                              id: cycle.id,
                              name: cycle.category?.name ?? "Anggaran 14 hari",
                            });
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--expense)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--expense-soft)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-baseline justify-between text-sm">
                  <span className="font-semibold tabular-nums">
                    {formatIDR(cycle.spent)} terpakai
                  </span>
                  <span className="text-xs tabular-nums text-[var(--foreground-subtle)]">
                    Batas {formatIDR(limit)}
                  </span>
                </div>

                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                  <div
                    className={`mf-progress-bar h-full w-full rounded-full ${
                      isOver
                        ? "bg-[var(--expense)]"
                        : isWarn
                          ? "bg-[var(--warning)]"
                          : "bg-[var(--income)]"
                    }`}
                    style={{ transform: `scaleX(${cRatio})` }}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between text-xs">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      isOver
                        ? "text-[var(--expense)]"
                        : isWarn
                          ? "text-[var(--warning)]"
                          : "text-[var(--income)]"
                    }`}
                  >
                    {isOver ? (
                      <>
                        <AlertCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Melebihi batas ({cPct}%)
                      </>
                    ) : isWarn ? (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Mendekati batas ({cPct}%)
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Normal ({cPct}%)
                      </>
                    )}
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      rem < 0
                        ? "text-[var(--expense)]"
                        : "text-[var(--foreground-muted)]"
                    }`}
                  >
                    Sisa {formatIDR(rem)}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Hapus anggaran "${deleteTarget?.name}"?`}
        description="Batas pengeluaran kategori ini akan dihapus, tanpa menghapus riwayat transaksi."
        confirmLabel="Hapus anggaran"
        destructive
        onConfirm={handleDeleteConfirmed}
      />
    </div>
  );
}
