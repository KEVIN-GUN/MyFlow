"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  Plus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { ACCOUNT_TYPE_LABELS, formatDateID, formatIDR } from "@/lib/utils";
import type { Account, Transaction } from "@/types/database";

interface DashboardClientProps {
  userId: string;
  initialHideBalance: boolean;
  totalNetWorth: number;
  periodIncome: number;
  periodExpense: number;
  periodStart: string;
  periodEnd: string;
  budgetLimit: number;
  budgetSpent: number;
  activeAccounts: Account[];
  recentTransactions: Transaction[];
}

export function DashboardClient({
  userId,
  initialHideBalance,
  totalNetWorth,
  periodIncome,
  periodExpense,
  periodStart,
  periodEnd,
  budgetLimit,
  budgetSpent,
  activeAccounts,
  recentTransactions,
}: DashboardClientProps) {
  const [hideBalance, setHideBalance] = useState(initialHideBalance);

  async function toggleHideBalance() {
    const next = !hideBalance;
    setHideBalance(next);
    const supabase = createClient();
    await supabase
      .from("profiles")
      .update({ hide_balance: next })
      .eq("id", userId);
  }

  const budgetPct =
    budgetLimit > 0 ? Math.round((budgetSpent / budgetLimit) * 100) : 0;
  const budgetRatio = Math.min(1, Math.max(0, budgetPct / 100));
  const budgetRemaining = budgetLimit - budgetSpent;

  return (
    <div className="space-y-6">
      <div
        className="mf-enter flex items-center justify-between gap-4"
        style={{ "--stagger": 0 } as React.CSSProperties}
      >
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
            Beranda
          </h1>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Periode {formatDateID(periodStart)} – {formatDateID(periodEnd)}
          </p>
        </div>
        <Link
          href="/transactions/new"
          className="hidden h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-medium text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] ease-[var(--ease-out)] hover:bg-[var(--primary-hover)] active:scale-[0.98] sm:inline-flex"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          Catat Transaksi
        </Link>
      </div>

      {/* Top Grid: Net Worth + Budget Summary */}
      <div className="grid gap-5 xl:grid-cols-2">
        {/* Hero Net Worth Card — quiet hairline split, zero card-inside-card */}
        <section
          className="mf-card mf-enter relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-[var(--primary)]"
          style={{ "--stagger": 1 } as React.CSSProperties}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--foreground-subtle)]">
              Total Saldo Bersih
            </span>
            <button
              type="button"
              onClick={toggleHideBalance}
              aria-label={hideBalance ? "Tampilkan saldo" : "Sembunyikan saldo"}
              aria-pressed={hideBalance}
              className="flex h-10 w-10 -mr-1.5 items-center justify-center rounded-xl text-[var(--foreground-muted)] transition-[background-color,color,transform] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] active:scale-95"
            >
              {hideBalance ? (
                <EyeOff className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Eye className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>
          </div>

          <p className="mt-1 font-display text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">
            <RollingNumber
              value={totalNetWorth}
              format="idr"
              masked={hideBalance}
              maskText="••••••••"
            />
          </p>

          <div className="mt-6 grid grid-cols-2 divide-x divide-[var(--border)] border-t border-[var(--border)] pt-4">
            <div className="pr-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--foreground-subtle)]">
                <ArrowDownLeft
                  className="h-3.5 w-3.5 text-[var(--income)]"
                  strokeWidth={1.75}
                />
                <span>Pemasukan</span>
              </div>
              <p className="mt-1.5 font-display text-base font-semibold text-[var(--income)] sm:text-lg">
                <RollingNumber
                  value={periodIncome}
                  format="idr"
                  sign="always"
                  masked={hideBalance}
                  maskText="••••••"
                />
              </p>
            </div>

            <div className="pl-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--foreground-subtle)]">
                <ArrowUpRight
                  className="h-3.5 w-3.5 text-[var(--expense)]"
                  strokeWidth={1.75}
                />
                <span>Pengeluaran</span>
              </div>
              <p className="mt-1.5 font-display text-base font-semibold text-[var(--expense)] sm:text-lg">
                <RollingNumber
                  value={periodExpense > 0 ? -periodExpense : 0}
                  format="idr"
                  sign="always"
                  masked={hideBalance}
                  maskText="••••••"
                />
              </p>
            </div>
          </div>
        </section>

        {/* Budget Summary Card */}
        <section
          className="mf-card mf-enter flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6"
          style={{ "--stagger": 2 } as React.CSSProperties}
        >
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">
                Ringkasan Anggaran
              </h2>
              <Link
                href="/budget"
                className="text-xs font-medium text-[var(--primary)] transition-opacity duration-[var(--dur-micro)] hover:underline"
              >
                Detail
              </Link>
            </div>
            <div className="mt-2.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-sm text-[var(--foreground-muted)]">
              <span>Terpakai</span>
              <RollingNumber
                value={budgetSpent}
                format="idr"
                className="font-semibold text-[var(--foreground)]"
              />
              <span>dari</span>
              <RollingNumber
                value={budgetLimit}
                format="idr-decimal"
                className="font-semibold text-[var(--foreground)]"
              />
            </div>
          </div>

          <div className="my-6">
            <div
              role="progressbar"
              aria-valuenow={Math.min(100, budgetPct)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Persentase pemakaian anggaran"
              className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]"
            >
              <div
                className={`mf-progress-bar h-full w-full rounded-full ${
                  budgetPct > 100
                    ? "bg-[var(--expense)]"
                    : budgetPct >= 80
                      ? "bg-[var(--warning)]"
                      : "bg-[var(--income)]"
                }`}
                style={{ transform: `scaleX(${budgetRatio})` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-medium text-[var(--foreground-muted)]">
              <RollingNumber value={budgetPct} format="percent" />
              <span>terpakai</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 font-semibold ${
                budgetRemaining < 0
                  ? "text-[var(--expense)]"
                  : "text-[var(--foreground)]"
              }`}
            >
              <span>Sisa</span>
              <RollingNumber value={budgetRemaining} format="idr-decimal" />
            </span>
          </div>
        </section>
      </div>

      {/* Active Accounts */}
      <section
        className="mf-enter space-y-3"
        style={{ "--stagger": 3 } as React.CSSProperties}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold tracking-[-0.01em]">
            Rekening & Dompet
          </h2>
          <Link
            href="/accounts"
            className="text-xs font-medium text-[var(--primary)] hover:underline"
          >
            Lihat Semua
          </Link>
        </div>

        {activeAccounts.length === 0 ? (
          <div className="mf-card rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-card)] p-6 text-center">
            <p className="text-sm text-[var(--foreground-muted)]">
              Belum ada rekening aktif.
            </p>
            <Link
              href="/accounts/new"
              className="mt-3 inline-flex h-9 items-center rounded-xl bg-[var(--primary)] px-4 text-xs font-medium text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--primary-hover)] active:scale-[0.98]"
            >
              Tambah Rekening
            </Link>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {activeAccounts.map((acc) => (
              <Link
                key={acc.id}
                href={`/transactions?account=${acc.id}`}
                className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 transition-[border-color,transform] duration-[var(--dur-micro)] ease-[var(--ease-out)] hover:-translate-y-0.5 hover:border-[var(--primary)]"
              >
                <p className="text-xs font-medium text-[var(--foreground-subtle)]">
                  {ACCOUNT_TYPE_LABELS[acc.type]}
                </p>
                <p className="mt-1 truncate font-display text-base font-semibold">
                  {acc.name}
                </p>
                <p className="mt-2 font-display text-lg font-semibold">
                  <RollingNumber
                    value={Number(acc.current_balance)}
                    format="idr"
                    masked={hideBalance}
                    maskText="••••••"
                  />
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Recent Transactions */}
      <section
        className="mf-card mf-enter rounded-2xl border border-[var(--border)] bg-[var(--surface-card)]"
        style={{ "--stagger": 4 } as React.CSSProperties}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <h2 className="font-display text-base font-semibold">
            Transaksi Terbaru
          </h2>
          <Link
            href="/transactions"
            className="text-xs font-medium text-[var(--primary)] hover:underline"
          >
            Semua Transaksi
          </Link>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-medium">Belum ada transaksi</p>
            <p className="mt-1 text-sm text-[var(--foreground-muted)]">
              Catat pemasukan atau pengeluaran pertamamu untuk melihatnya di sini.
            </p>
            <Link
              href="/transactions/new"
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-medium text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--primary-hover)] active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              Tambah Transaksi
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {recentTransactions.map((tx) => {
              const isExpense = tx.type === "expense";
              const isIncome = tx.type === "income";
              const isTransfer = tx.type === "transfer";

              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]/50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isExpense
                          ? "bg-[var(--expense-soft)] text-[var(--expense)]"
                          : isIncome
                            ? "bg-[var(--income-soft)] text-[var(--income)]"
                            : "bg-[var(--transfer-soft)] text-[var(--transfer)]"
                      }`}
                    >
                      {isExpense ? (
                        <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
                      ) : isIncome ? (
                        <ArrowDownLeft className="h-4 w-4" strokeWidth={1.75} />
                      ) : (
                        <ArrowLeftRight className="h-4 w-4" strokeWidth={1.75} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--foreground)]">
                        {tx.merchant ||
                          tx.notes ||
                          tx.category?.name ||
                          "Transaksi"}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--foreground-subtle)]">
                        <span>{formatDateID(tx.transaction_date)}</span>
                        <span
                          aria-hidden="true"
                          className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                        />
                        {isTransfer ? (
                          <span className="truncate">
                            {tx.account?.name ?? ""} ke{" "}
                            {tx.destination_account?.name ?? ""}
                          </span>
                        ) : (
                          <>
                            <span className="truncate">
                              {tx.category?.name ?? "Umum"}
                            </span>
                            {tx.account?.name && (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                                />
                                <span className="truncate">
                                  {tx.account.name}
                                </span>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`whitespace-nowrap text-sm font-semibold tabular-nums ${
                      isExpense
                        ? "text-[var(--expense)]"
                        : isIncome
                          ? "text-[var(--income)]"
                          : "text-[var(--foreground)]"
                    }`}
                  >
                    {isExpense ? "-" : isIncome ? "+" : ""}
                    {formatIDR(Number(tx.amount))}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
