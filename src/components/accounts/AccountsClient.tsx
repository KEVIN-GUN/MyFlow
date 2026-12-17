"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Landmark,
  MoreVertical,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { ACCOUNT_TYPE_LABELS, formatIDR } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { RollingNumber } from "@/components/ui/RollingNumber";
import type { Account, AccountType } from "@/types/database";

const TYPE_ICONS: Record<
  AccountType,
  React.ComponentType<{ className?: string; strokeWidth?: number }>
> = {
  cash: Wallet,
  bank: Landmark,
  ewallet: CreditCard,
  credit_card: CreditCard,
  savings: PiggyBank,
  investment: TrendingUp,
};

export function AccountsClient({
  initialAccounts,
}: {
  initialAccounts: Account[];
}) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>(initialAccounts);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null);

  useEffect(() => {
    setAccounts(initialAccounts);
  }, [initialAccounts]);

  useEffect(() => {
    if (!openMenuId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-account-menu]")) {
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

  const activeAccounts = accounts.filter((a) => !a.is_archived);
  const archivedAccounts = accounts.filter((a) => a.is_archived);

  const totalNetWorth = accounts
    .filter((a) => a.include_in_net_worth)
    .reduce((sum, a) => sum + Number(a.current_balance), 0);

  const grouped = activeAccounts.reduce<Record<string, Account[]>>(
    (acc, item) => {
      acc[item.type] = acc[item.type] ?? [];
      acc[item.type].push(item);
      return acc;
    },
    {}
  );

  async function handleToggleArchive(account: Account) {
    setOpenMenuId(null);
    const nextArchived = !account.is_archived;
    const nextInclude = !nextArchived;

    const supabase = createClient();
    const { error } = await supabase
      .from("accounts")
      .update({
        is_archived: nextArchived,
        include_in_net_worth: nextInclude,
      })
      .eq("id", account.id);

    if (error) {
      toast.error(error.message);
      return;
    }

    setAccounts((prev) =>
      prev.map((a) =>
        a.id === account.id
          ? {
              ...a,
              is_archived: nextArchived,
              include_in_net_worth: nextInclude,
            }
          : a
      )
    );
    toast.success(
      nextArchived
        ? "Rekening diarsipkan dan dikecualikan dari total saldo."
        : "Rekening berhasil diaktifkan kembali."
    );
    router.refresh();
  }

  async function handleDeleteConfirmed() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    const supabase = createClient();
    const { error } = await supabase
      .from("accounts")
      .delete()
      .eq("id", target.id);
    if (error) {
      toast.error(error.message);
      return;
    }

    setAccounts((prev) => prev.filter((a) => a.id !== target.id));
    toast.success(`Rekening "${target.name}" berhasil dihapus.`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div
        className="mf-enter flex items-center justify-between gap-4"
        style={{ "--stagger": 0 } as React.CSSProperties}
      >
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
            Rekening
          </h1>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Kelola rekening bank, dompet digital, tunai, dan investasi kamu.
          </p>
        </div>
        <Link
          href="/accounts/new"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-medium text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] ease-[var(--ease-out)] hover:bg-[var(--primary-hover)] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          <span>Tambah</span>
        </Link>
      </div>

      {/* Summary Card */}
      <section
        className="mf-card mf-enter relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 sm:p-6 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-[var(--primary)]"
        style={{ "--stagger": 1 } as React.CSSProperties}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[var(--foreground-subtle)]">
              Total Saldo Bersih Terhitung
            </p>
            <p className="mt-1.5 font-display text-3xl font-semibold tracking-[-0.025em]">
              <RollingNumber value={totalNetWorth} format="idr" />
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-[var(--foreground-muted)]">
              <span>{activeAccounts.length} rekening aktif</span>
              {archivedAccounts.length > 0 && (
                <>
                  <span
                    aria-hidden="true"
                    className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                  />
                  <span>{archivedAccounts.length} diarsipkan</span>
                </>
              )}
            </div>
          </div>
          <Link
            href="/accounts/new"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 text-sm font-medium text-[var(--foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--border)]/60 active:scale-[0.98] sm:hidden"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            Tambah Rekening
          </Link>
        </div>
      </section>

      {/* Grouped Active Accounts */}
      {activeAccounts.length === 0 ? (
        <section className="mf-card rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-card)] p-8 text-center">
          <p className="font-display text-base font-semibold">
            Belum ada rekening aktif
          </p>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Tambahkan rekening bank, e-wallet, atau tunai pertamamu untuk mulai
            mencatat.
          </p>
          <Link
            href="/accounts/new"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-medium text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--primary-hover)] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            Tambah Rekening
          </Link>
        </section>
      ) : (
        <div
          className="mf-enter space-y-4"
          style={{ "--stagger": 2 } as React.CSSProperties}
        >
          {Object.entries(grouped).map(([typeKey, items]) => {
            const type = typeKey as AccountType;
            const Icon = TYPE_ICONS[type] ?? Wallet;
            const subtotal = items.reduce(
              (s, i) => s + Number(i.current_balance),
              0
            );

            return (
              <section
                key={type}
                className="mf-card rounded-2xl border border-[var(--border)] bg-[var(--surface-card)]"
              >
                <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--foreground-muted)]">
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </div>
                    <span className="font-display text-sm font-semibold">
                      {ACCOUNT_TYPE_LABELS[type]}
                    </span>
                    <span className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-xs font-medium tabular-nums text-[var(--foreground-muted)]">
                      {items.length}
                    </span>
                  </div>
                  <span className="text-sm font-semibold text-[var(--foreground)]">
                    <RollingNumber value={subtotal} format="idr" />
                  </span>
                </div>

                <div className="divide-y divide-[var(--border)]">
                  {items.map((account) => (
                    <div
                      key={account.id}
                      className="flex items-center justify-between gap-3 px-5 py-4 transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[var(--foreground)]">
                          {account.name}
                        </p>
                        <Link
                          href={`/transactions?account=${account.id}`}
                          className="mt-0.5 inline-block text-xs font-medium text-[var(--primary)] hover:underline"
                        >
                          Lihat riwayat transaksi
                        </Link>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="font-semibold tabular-nums text-[var(--foreground)]">
                            {formatIDR(Number(account.current_balance))}
                          </p>
                          <p className="text-xs text-[var(--foreground-subtle)]">
                            {account.include_in_net_worth
                              ? "Masuk total saldo"
                              : "Dikecualikan"}
                          </p>
                        </div>

                        <div className="relative" data-account-menu>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId((cur) =>
                                cur === account.id ? null : account.id
                              )
                            }
                            aria-label={`Aksi untuk ${account.name}`}
                            aria-expanded={openMenuId === account.id}
                            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--foreground-subtle)] transition-[background-color,color] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                          >
                            <MoreVertical className="h-4 w-4" strokeWidth={1.75} />
                          </button>

                          {openMenuId === account.id && (
                            <div className="mf-popover mf-float absolute right-0 z-20 mt-1 w-44 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-1.5">
                              <Link
                                href={`/accounts/${account.id}/edit`}
                                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--foreground)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
                              >
                                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                                Edit
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleToggleArchive(account)}
                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-[var(--foreground)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
                              >
                                <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                                Arsipkan
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setDeleteTarget(account);
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-[var(--expense)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--expense-soft)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                Hapus
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Archived Accounts Section */}
      {archivedAccounts.length > 0 && (
        <section
          className="mf-card mf-enter overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-card)]"
          style={{ "--stagger": 3 } as React.CSSProperties}
        >
          <button
            type="button"
            onClick={() => setShowArchive((s) => !s)}
            aria-expanded={showArchive}
            className="flex min-h-[52px] w-full items-center justify-between px-5 py-4 text-left transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]/50"
          >
            <span className="text-sm font-medium text-[var(--foreground-muted)]">
              Arsip ({archivedAccounts.length})
            </span>
            {showArchive ? (
              <ChevronDown
                className="h-4 w-4 text-[var(--foreground-subtle)]"
                strokeWidth={1.75}
              />
            ) : (
              <ChevronRight
                className="h-4 w-4 text-[var(--foreground-subtle)]"
                strokeWidth={1.75}
              />
            )}
          </button>

          {showArchive && (
            <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {archivedAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 opacity-85"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{acc.name}</p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--foreground-subtle)]">
                      <span>{ACCOUNT_TYPE_LABELS[acc.type]}</span>
                      <span
                        aria-hidden="true"
                        className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                      />
                      <span>Diarsipkan</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatIDR(Number(acc.current_balance))}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleArchive(acc)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 text-xs font-medium transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Pulihkan
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(acc)}
                      aria-label={`Hapus ${acc.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--expense)] transition-colors duration-[var(--dur-micro)] hover:bg-[var(--expense-soft)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Hapus rekening "${deleteTarget?.name}"?`}
        description="Seluruh transaksi yang terkait dengan rekening ini juga akan ikut terhapus permanen."
        confirmLabel="Ya, hapus rekening"
        destructive
        onConfirm={handleDeleteConfirmed}
      />
    </div>
  );
}
