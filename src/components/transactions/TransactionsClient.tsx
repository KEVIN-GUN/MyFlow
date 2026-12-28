"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  FileSpreadsheet,
  Filter,
  Image as ImageIcon,
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { applyTransactionBalanceDelta } from "@/lib/recurring/engine";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { SelectField } from "@/components/ui/SelectField";
import { formatDateID, formatIDR, toISODate } from "@/lib/utils";
import type { Account, Category, Transaction } from "@/types/database";

interface TransactionsClientProps {
  initialTransactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  initialAccountFilter?: string;
  initialCategoryFilter?: string;
}

export function TransactionsClient({
  initialTransactions,
  accounts,
  categories,
  initialAccountFilter = "",
  initialCategoryFilter = "",
}: TransactionsClientProps) {
  const router = useRouter();
  const [transactions, setTransactions] =
    useState<Transaction[]>(initialTransactions);
  const [typeFilter, setTypeFilter] = useState<
    "all" | "income" | "expense" | "transfer"
  >("all");
  const [accountFilter, setAccountFilter] = useState(initialAccountFilter);
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryFilter);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(
    Boolean(initialAccountFilter || initialCategoryFilter)
  );
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);

  useEffect(() => {
    setTransactions(initialTransactions);
  }, [initialTransactions]);

  useEffect(() => {
    if (!openMenuId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-tx-menu]")) {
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

  const filtered = useMemo(() => {
    return transactions.filter((tx) => {
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;
      if (
        accountFilter &&
        tx.account_id !== accountFilter &&
        tx.destination_account_id !== accountFilter
      ) {
        return false;
      }
      if (categoryFilter && tx.category_id !== categoryFilter) return false;
      if (dateFrom && tx.transaction_date < dateFrom) return false;
      if (dateTo && tx.transaction_date > dateTo) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${tx.merchant ?? ""} ${tx.notes ?? ""} ${
          tx.category?.name ?? ""
        } ${tx.account?.name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    transactions,
    typeFilter,
    accountFilter,
    categoryFilter,
    dateFrom,
    dateTo,
    search,
  ]);

  const summary = useMemo(() => {
    return filtered.reduce(
      (acc, tx) => {
        if (tx.type === "income") acc.income += Number(tx.amount);
        if (tx.type === "expense") acc.expense += Number(tx.amount);
        return acc;
      },
      { income: 0, expense: 0 }
    );
  }, [filtered]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      const list = map.get(tx.transaction_date) ?? [];
      list.push(tx);
      map.set(tx.transaction_date, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  async function handleViewReceipt(path: string) {
    const supabase = createClient();
    const { data, error } = await supabase.storage
      .from("receipts")
      .createSignedUrl(path, 300);
    if (error || !data?.signedUrl) {
      toast.error("Gagal memuat foto struk.");
      return;
    }
    setReceiptUrl(data.signedUrl);
  }

  async function handleSoftDeleteConfirmed() {
    if (!deleteTarget) return;
    const tx = deleteTarget;
    setDeleteTarget(null);

    const supabase = createClient();
    const deletedAt = new Date().toISOString();

    const { error } = await supabase
      .from("transactions")
      .update({ deleted_at: deletedAt })
      .eq("id", tx.id);

    if (error) {
      toast.error(error.message);
      return;
    }

    if (
      tx.type === "expense" ||
      tx.type === "income" ||
      tx.type === "transfer"
    ) {
      await applyTransactionBalanceDelta(
        supabase,
        tx.type,
        Number(tx.amount),
        tx.account_id,
        tx.destination_account_id,
        true
      );
    }

    setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
    router.refresh();

    toast.success("Transaksi dipindahkan ke Tempat Sampah.", {
      action: {
        label: "Urungkan",
        onClick: async () => {
          const sb = createClient();
          await sb
            .from("transactions")
            .update({ deleted_at: null })
            .eq("id", tx.id);
          if (
            tx.type === "expense" ||
            tx.type === "income" ||
            tx.type === "transfer"
          ) {
            await applyTransactionBalanceDelta(
              sb,
              tx.type,
              Number(tx.amount),
              tx.account_id,
              tx.destination_account_id,
              false
            );
          }
          setTransactions((prev) => [tx, ...prev]);
          router.refresh();
          toast.success("Penghapusan dibatalkan.");
        },
      },
    });
  }

  const today = toISODate(new Date());

  return (
    <div className="space-y-5">
      {/* Header */}
      <div
        className="mf-enter flex flex-wrap items-center justify-between gap-3"
        style={{ "--stagger": 0 } as React.CSSProperties}
      >
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
            Transaksi
          </h1>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Riwayat pemasukan, pengeluaran, dan transfer antar rekening.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/transactions/import"
            className="mf-card inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-3 text-xs font-medium text-[var(--foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
          >
            <FileSpreadsheet
              className="h-3.5 w-3.5 text-[var(--primary)]"
              strokeWidth={1.75}
            />
            Impor Mutasi
          </Link>
          <Link
            href="/transactions/recover"
            className="mf-card inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-3 text-xs font-medium text-[var(--foreground-muted)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            Pulihkan Terhapus
          </Link>
          <Link
            href="/transactions/new"
            className="hidden h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-xs font-medium text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--primary-hover)] active:scale-[0.98] sm:inline-flex"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            Catat
          </Link>
        </div>
      </div>

      {/* Type Tabs + Search + Filter Toggle */}
      <div
        className="mf-card mf-enter space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5"
        style={{ "--stagger": 1 } as React.CSSProperties}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Filter tipe transaksi"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--surface-subtle)] p-1"
          >
            {(
              [
                { id: "all", label: "Semua" },
                { id: "expense", label: "Pengeluaran" },
                { id: "income", label: "Pemasukan" },
                { id: "transfer", label: "Transfer" },
              ] as const
            ).map((tab) => {
              const active = typeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTypeFilter(tab.id)}
                  className={`h-8 rounded-lg px-3 text-xs transition-[background-color,color,transform] duration-[var(--dur-micro)] ease-[var(--ease-out)] active:scale-[0.98] ${
                    active
                      ? "mf-card bg-[var(--surface-card)] font-semibold text-[var(--foreground)]"
                      : "font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[var(--foreground-subtle)]"
                strokeWidth={1.75}
              />
              <input
                type="text"
                aria-label="Cari transaksi"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari transaksi"
                className="h-9 w-44 rounded-lg border border-[var(--border)] bg-[var(--surface)] pr-3 pl-8 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-subtle)] sm:w-56"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              aria-expanded={showFilters}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-[background-color,border-color,color] duration-[var(--dur-micro)] ${
                showFilters
                  ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
              Filter
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="grid gap-3 border-t border-[var(--border)] pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--foreground-subtle)]">
                Dari Tanggal
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--foreground-subtle)]">
                Sampai Tanggal
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--foreground-subtle)]">
                Rekening
              </label>
              <SelectField
                size="sm"
                ariaLabel="Filter rekening"
                value={accountFilter}
                onValueChange={setAccountFilter}
                options={[
                  { value: "", label: "Semua Rekening" },
                  ...accounts.map((a) => ({ value: a.id, label: a.name })),
                ]}
                className="w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--foreground-subtle)]">
                Kategori
              </label>
              <div className="flex gap-1.5">
                <SelectField
                  size="sm"
                  ariaLabel="Filter kategori"
                  value={categoryFilter}
                  onValueChange={setCategoryFilter}
                  options={[
                    { value: "", label: "Semua Kategori" },
                    ...categories.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                  className="flex-1"
                />
                <button
                  type="button"
                  onClick={() => {
                    setAccountFilter("");
                    setCategoryFilter("");
                    setDateFrom("");
                    setDateTo("");
                    setSearch("");
                    setTypeFilter("all");
                  }}
                  title="Atur ulang filter"
                  aria-label="Atur ulang filter"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--foreground-subtle)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                >
                  <Filter className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Filtered Period Summary with RollingNumber */}
      <div
        className="mf-enter grid grid-cols-2 gap-3"
        style={{ "--stagger": 2 } as React.CSSProperties}
      >
        <div className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--foreground-subtle)]">
            Total Pemasukan
          </p>
          <p className="mt-1.5 font-display text-lg font-semibold tracking-[-0.02em] text-[var(--income)] sm:text-xl">
            <RollingNumber value={summary.income} format="idr" sign="always" />
          </p>
        </div>
        <div className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--foreground-subtle)]">
            Total Pengeluaran
          </p>
          <p className="mt-1.5 font-display text-lg font-semibold tracking-[-0.02em] text-[var(--expense)] sm:text-xl">
            <RollingNumber
              value={summary.expense > 0 ? -summary.expense : 0}
              format="idr"
              sign="always"
            />
          </p>
        </div>
      </div>

      {/* Grouped Transaction List */}
      {groupedByDate.length === 0 ? (
        <section className="mf-card rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-card)] p-10 text-center">
          <p className="font-display text-base font-semibold">
            Belum ada transaksi
          </p>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Catat pemasukan atau pengeluaran pertamamu, atau impor mutasi bank.
          </p>
          <Link
            href="/transactions/new"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-medium text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--primary-hover)] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            Tambah Transaksi
          </Link>
        </section>
      ) : (
        <div
          className="mf-enter space-y-4"
          style={{ "--stagger": 3 } as React.CSSProperties}
        >
          {groupedByDate.map(([dateStr, items]) => {
            const dailyNet = items.reduce((sum, tx) => {
              if (tx.type === "income") return sum + Number(tx.amount);
              if (tx.type === "expense") return sum - Number(tx.amount);
              return sum;
            }, 0);

            return (
              <section
                key={dateStr}
                className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--foreground-muted)]">
                    {dateStr === today && (
                      <>
                        <span className="font-semibold text-[var(--foreground)]">
                          Hari ini
                        </span>
                        <span
                          aria-hidden="true"
                          className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                        />
                      </>
                    )}
                    <span>{formatDateID(dateStr, "long")}</span>
                  </div>
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      dailyNet > 0
                        ? "text-[var(--income)]"
                        : dailyNet < 0
                          ? "text-[var(--expense)]"
                          : "text-[var(--foreground-subtle)]"
                    }`}
                  >
                    {dailyNet > 0 ? "+" : ""}
                    {formatIDR(dailyNet)}
                  </span>
                </div>

                <div className="divide-y divide-[var(--border)]">
                  {items.map((tx) => {
                    const isExpense = tx.type === "expense";
                    const isIncome = tx.type === "income";
                    const isTransfer = tx.type === "transfer";
                    const isAdjustment = tx.type === "balance_adjustment";
                    const isExpanded = expandedId === tx.id;

                    return (
                      <div key={tx.id}>
                        <div
                          role="button"
                          tabIndex={0}
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedId((curr) =>
                              curr === tx.id ? null : tx.id
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setExpandedId((curr) =>
                                curr === tx.id ? null : tx.id
                              );
                            }
                          }}
                          className={`flex cursor-pointer items-center justify-between gap-3 px-5 py-3.5 transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)] ${
                            isExpanded ? "bg-[var(--surface-subtle)]/35" : ""
                          }`}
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
                                <ArrowUpRight
                                  className="h-4 w-4"
                                  strokeWidth={1.75}
                                />
                              ) : isIncome ? (
                                <ArrowDownLeft
                                  className="h-4 w-4"
                                  strokeWidth={1.75}
                                />
                              ) : (
                                <ArrowLeftRight
                                  className="h-4 w-4"
                                  strokeWidth={1.75}
                                />
                              )}
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-sm font-medium text-[var(--foreground)]">
                                  {tx.merchant ||
                                    tx.notes ||
                                    (isTransfer
                                      ? "Transfer antar rekening"
                                      : isAdjustment
                                        ? "Penyesuaian saldo"
                                        : tx.category?.name || "Transaksi")}
                                </p>
                                {tx.receipt_path && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleViewReceipt(tx.receipt_path!);
                                    }}
                                    title="Lihat foto struk"
                                    className="inline-flex h-6 items-center gap-1 rounded-md bg-[var(--surface-subtle)] px-2 text-[11px] font-medium text-[var(--primary)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--border)]/60"
                                  >
                                    <ImageIcon
                                      className="h-3 w-3"
                                      strokeWidth={1.75}
                                    />
                                    Struk
                                  </button>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--foreground-subtle)]">
                                {isTransfer ? (
                                  <span className="truncate">
                                    {tx.account?.name ?? ""} ke{" "}
                                    {tx.destination_account?.name ?? ""}
                                  </span>
                                ) : (
                                  <>
                                    <span className="truncate">
                                      {tx.category?.name ??
                                        (isAdjustment ? "Penyesuaian" : "Umum")}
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
                                {tx.source === "import" && (
                                  <>
                                    <span
                                      aria-hidden="true"
                                      className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                                    />
                                    <span>Impor</span>
                                  </>
                                )}
                                {tx.source === "recurring" && (
                                  <>
                                    <span
                                      aria-hidden="true"
                                      className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                                    />
                                    <span>Berulang</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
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

                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-[var(--foreground-subtle)] transition-transform duration-[var(--dur-short)] ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                              strokeWidth={1.75}
                            />

                            {!isAdjustment && (
                              <div
                                className="relative"
                                data-tx-menu
                                onClick={(e) => e.stopPropagation()}
                                onKeyDown={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenMenuId((c) =>
                                      c === tx.id ? null : tx.id
                                    )
                                  }
                                  aria-label="Menu transaksi"
                                  aria-expanded={openMenuId === tx.id}
                                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--foreground-subtle)] transition-[background-color,color] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                                >
                                  <MoreVertical
                                    className="h-4 w-4"
                                    strokeWidth={1.75}
                                  />
                                </button>
                                {openMenuId === tx.id && (
                                  <div className="mf-popover mf-float absolute right-0 z-20 mt-1 w-36 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-1.5">
                                    <Link
                                      href={`/transactions/${tx.id}/edit`}
                                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--foreground)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
                                    >
                                      <Pencil
                                        className="h-3.5 w-3.5"
                                        strokeWidth={1.75}
                                      />
                                      Edit
                                    </Link>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setDeleteTarget(tx);
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--expense)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--expense-soft)]"
                                    >
                                      <Trash2
                                        className="h-3.5 w-3.5"
                                        strokeWidth={1.75}
                                      />
                                      Hapus
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="border-t border-[var(--border)]/60 bg-[var(--surface-subtle)]/35 px-5 py-3.5 text-xs">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0 flex-1 space-y-1">
                                <p className="font-semibold text-[var(--foreground-muted)]">
                                  Catatan
                                </p>
                                {tx.notes ? (
                                  <p className="whitespace-pre-wrap break-words leading-relaxed text-[var(--foreground)]">
                                    {tx.notes}
                                  </p>
                                ) : (
                                  <p className="italic text-[var(--foreground-subtle)]">
                                    Belum ada catatan untuk transaksi ini.
                                  </p>
                                )}
                              </div>

                              <div className="flex shrink-0 flex-col gap-1.5 sm:items-end">
                                <p className="font-semibold text-[var(--foreground-muted)]">
                                  Foto Struk
                                </p>
                                {tx.receipt_path ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleViewReceipt(tx.receipt_path!)
                                    }
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-xs font-medium text-[var(--primary)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--primary-soft)]"
                                  >
                                    <ImageIcon
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.75}
                                    />
                                    Lihat Foto Struk
                                  </button>
                                ) : (
                                  <span className="italic text-[var(--foreground-subtle)]">
                                    Tidak ada foto struk
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus transaksi ini?"
        description="Transaksi akan dipindahkan ke Tempat Sampah selama 30 hari dan saldo rekening otomatis disesuaikan."
        confirmLabel="Hapus transaksi"
        destructive
        onConfirm={handleSoftDeleteConfirmed}
      />

      {/* Receipt Preview Lightbox */}
      <Dialog.Root
        open={Boolean(receiptUrl)}
        onOpenChange={(o) => !o && setReceiptUrl(null)}
      >
        <Dialog.Portal>
          <Dialog.Overlay
            className="fixed inset-0 z-50 backdrop-blur-[1px]"
            style={{ backgroundColor: "var(--backdrop)" }}
          />
          <Dialog.Content className="mf-float fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <Dialog.Title className="font-display text-base font-semibold">
                Foto Struk Transaksi
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Tutup"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--foreground-muted)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </Dialog.Close>
            </div>
            {receiptUrl && (
              <img
                src={receiptUrl}
                alt="Foto struk transaksi"
                className="max-h-[70vh] w-full rounded-xl object-contain"
              />
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
