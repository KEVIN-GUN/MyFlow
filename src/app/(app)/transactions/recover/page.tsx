"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { applyTransactionBalanceDelta } from "@/lib/recurring/engine";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatDateID, formatIDR } from "@/lib/utils";
import type { Transaction } from "@/types/database";

export default function RecoverTransactionsPage() {
  const router = useRouter();
  const [deletedItems, setDeletedItems] = useState<Transaction[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [permDeleteTarget, setPermDeleteTarget] = useState<Transaction | null>(null);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const { data } = await supabase
        .from("transactions")
        .select("*, account:accounts!transactions_account_id_fkey(id, name), category:categories(id, name)")
        .not("deleted_at", "is", null)
        .gte("deleted_at", thirtyDaysAgo)
        .order("deleted_at", { ascending: false });

      setDeletedItems((data as Transaction[]) ?? []);
      setLoading(false);
    }
    load();
  }, []);

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleRestoreSelected() {
    if (selectedIds.length === 0) return;
    const supabase = createClient();
    const toRestore = deletedItems.filter((item) => selectedIds.includes(item.id));

    for (const tx of toRestore) {
      const { error } = await supabase
        .from("transactions")
        .update({ deleted_at: null })
        .eq("id", tx.id);

      if (!error && (tx.type === "expense" || tx.type === "income" || tx.type === "transfer")) {
        await applyTransactionBalanceDelta(
          supabase,
          tx.type,
          Number(tx.amount),
          tx.account_id,
          tx.destination_account_id,
          false
        );
      }
    }

    setDeletedItems((prev) => prev.filter((x) => !selectedIds.includes(x.id)));
    setSelectedIds([]);
    toast.success(`${toRestore.length} transaksi berhasil dipulihkan.`);
    router.refresh();
  }

  async function handlePermanentDelete() {
    if (!permDeleteTarget) return;
    const tx = permDeleteTarget;
    setPermDeleteTarget(null);

    const supabase = createClient();
    if (tx.receipt_path) {
      await supabase.storage.from("receipts").remove([tx.receipt_path]);
    }
    const { error } = await supabase.from("transactions").delete().eq("id", tx.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setDeletedItems((prev) => prev.filter((x) => x.id !== tx.id));
    toast.success("Transaksi dihapus permanen.");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/transactions"
            aria-label="Kembali"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-card)] hover:bg-[var(--surface-subtle)]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
              Pulihkan Transaksi
            </h1>
            <p className="text-xs text-[var(--foreground-subtle)]">
              Tempat sampah menyimpan transaksi terhapus selama 30 hari.
            </p>
          </div>
        </div>

        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={handleRestoreSelected}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)]"
          >
            <RotateCcw className="h-4 w-4" />
            Pulihkan ({selectedIds.length})
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-[var(--foreground-muted)]">Memeriksa tempat sampah...</p>
      ) : deletedItems.length === 0 ? (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-8 text-center">
          <p className="font-display text-base font-semibold">Tidak ada transaksi terhapus</p>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Transaksi yang kamu hapus dalam 30 hari terakhir akan muncul di sini.
          </p>
        </section>
      ) : (
        <section className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-card)]">
          {deletedItems.map((tx) => (
            <div key={tx.id} className="flex items-center justify-between gap-3 px-5 py-4">
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(tx.id)}
                  onChange={() => toggleSelect(tx.id)}
                  className="h-4 w-4 rounded accent-[var(--primary)]"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {tx.merchant || tx.notes || tx.category?.name || "Transaksi"}
                  </p>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--foreground-subtle)]">
                    <span>{formatDateID(tx.transaction_date)}</span>
                    {tx.account?.name && (
                      <>
                        <span
                          aria-hidden="true"
                          className="h-3 w-px shrink-0 bg-[var(--border-strong)]"
                        />
                        <span>{tx.account.name}</span>
                      </>
                    )}
                  </div>
                </div>
              </label>

              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tabular-nums">
                  {formatIDR(Number(tx.amount))}
                </span>
                <button
                  type="button"
                  onClick={() => setPermDeleteTarget(tx)}
                  title="Hapus permanen"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--expense)] hover:bg-[var(--expense-soft)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(permDeleteTarget)}
        onOpenChange={(o) => !o && setPermDeleteTarget(null)}
        title="Hapus permanen?"
        description="Transaksi dan foto struk terkait akan dihapus selamanya dan tidak dapat dipulihkan lagi."
        confirmLabel="Hapus permanen"
        destructive
        onConfirm={handlePermanentDelete}
      />
    </div>
  );
}
