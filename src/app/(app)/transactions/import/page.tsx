"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { applyTransactionBalanceDelta } from "@/lib/recurring/engine";
import { SelectField } from "@/components/ui/SelectField";
import { formatDateID, formatIDR } from "@/lib/utils";
import type { Account, Category } from "@/types/database";

interface ImportRow {
  rowIndex: number;
  date: string;
  description: string;
  amount: number;
  type: "expense" | "income";
  merchant: string;
  isDuplicate: boolean;
  selected: boolean;
  categoryId: string;
}

export default function ImportStatementPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [targetAccountId, setTargetAccountId] = useState("");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const [{ data: accs }, { data: cats }] = await Promise.all([
        supabase.from("accounts").select("*").eq("is_archived", false).order("created_at"),
        supabase.from("categories").select("*").order("name"),
      ]);
      const accList = (accs as Account[]) ?? [];
      setAccounts(accList);
      setCategories((cats as Category[]) ?? []);
      if (accList[0]) setTargetAccountId(accList[0].id);
    }
    load();
  }, []);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setParsing(true);
    setFileName(file.name);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/import/parse", { method: "POST", body: fd });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Gagal membaca file.");
        return;
      }

      if (!data.rows || data.rows.length === 0) {
        toast.warning("Tidak ada baris mutasi yang terdeteksi dari file tersebut.");
        setRows([]);
        return;
      }

      const defaultExpenseCat = categories.find((c) => c.flow_type === "expense")?.id ?? "";
      const defaultIncomeCat = categories.find((c) => c.flow_type === "income")?.id ?? "";

      setRows(
        data.rows.map((r: Omit<ImportRow, "selected" | "categoryId">) => ({
          ...r,
          selected: !r.isDuplicate,
          categoryId: r.type === "income" ? defaultIncomeCat : defaultExpenseCat,
        }))
      );
      toast.success(`Berhasil mendeteksi ${data.rows.length} baris mutasi.`);
    } finally {
      setParsing(false);
    }
  }

  async function handleCommitImport() {
    const selectedRows = rows.filter((r) => r.selected);
    if (selectedRows.length === 0) {
      toast.error("Pilih minimal 1 baris untuk diimpor.");
      return;
    }
    if (!targetAccountId) {
      toast.error("Pilih rekening tujuan terlebih dahulu.");
      return;
    }

    setCommitting(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const payload = selectedRows.map((r) => ({
        user_id: user.id,
        type: r.type,
        transaction_date: r.date,
        amount: r.amount,
        account_id: targetAccountId,
        category_id: r.categoryId || null,
        merchant: r.merchant || null,
        notes: r.description,
        source: "import" as const,
      }));

      const { error } = await supabase.from("transactions").insert(payload);
      if (error) {
        toast.error(error.message);
        return;
      }

      // Apply net balance delta
      let netDelta = 0;
      for (const r of selectedRows) {
        netDelta += r.type === "income" ? r.amount : -r.amount;
      }
      if (netDelta !== 0) {
        await applyTransactionBalanceDelta(
          supabase,
          netDelta > 0 ? "income" : "expense",
          Math.abs(netDelta),
          targetAccountId
        );
      }

      toast.success(`${selectedRows.length} transaksi mutasi berhasil diimpor.`);
      router.push("/transactions");
      router.refresh();
    } finally {
      setCommitting(false);
    }
  }

  const selectedCount = rows.filter((r) => r.selected).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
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
              Impor Mutasi Bank
            </h1>
            <p className="text-xs text-[var(--foreground-subtle)]">
              Unggah file Excel (.xlsx/.xls), CSV, atau PDF mutasi rekening untuk pratinjau sebelum disimpan.
            </p>
          </div>
        </div>
      </div>

      {/* Upload & Target Account */}
      <section className="mf-card grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-sm font-medium">Rekening Tujuan Impor</label>
          <SelectField
            ariaLabel="Rekening tujuan impor"
            value={targetAccountId}
            onValueChange={setTargetAccountId}
            placeholder="Pilih Rekening"
            options={accounts.map((acc) => ({ value: acc.id, label: acc.name }))}
            className="h-11 w-full"
          />
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium">File Mutasi (.xlsx, .csv, .pdf)</p>
          <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]">
            <Upload className="h-4 w-4 text-[var(--primary)]" />
            <span>{parsing ? "Memproses file..." : fileName || "Pilih file mutasi..."}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.pdf"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>
      </section>

      {/* Preview Table */}
      {rows.length > 0 && (
        <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-[var(--primary)]" />
              <h2 className="font-display text-base font-bold">
                Pratinjau ({selectedCount} dari {rows.length} dipilih)
              </h2>
            </div>

            <button
              type="button"
              disabled={committing || selectedCount === 0}
              onClick={handleCommitImport}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {committing ? "Menyimpan..." : `Konfirmasi Impor (${selectedCount})`}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs text-[var(--foreground-subtle)]">
                  <th className="py-2.5 pr-3">Pilih</th>
                  <th className="py-2.5 pr-3">Tanggal</th>
                  <th className="py-2.5 pr-3">Keterangan</th>
                  <th className="py-2.5 pr-3">Tipe</th>
                  <th className="py-2.5 pr-3">Kategori</th>
                  <th className="py-2.5 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {rows.map((row, idx) => (
                  <tr key={row.rowIndex} className={row.isDuplicate ? "opacity-70" : ""}>
                    <td className="py-3 pr-3">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, selected: e.target.checked } : r
                            )
                          )
                        }
                        className="h-4 w-4 rounded accent-[var(--primary)]"
                      />
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-xs">
                      {formatDateID(row.date)}
                    </td>
                    <td className="py-3 pr-3">
                      <p className="max-w-xs truncate font-medium">{row.description}</p>
                      {row.isDuplicate && (
                        <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-[var(--warning-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warning)]">
                          <AlertTriangle className="h-3 w-3" />
                          Terdeteksi mirip transaksi lama
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <SelectField
                        size="sm"
                        ariaLabel="Tipe transaksi baris impor"
                        value={row.type}
                        onValueChange={(val) => {
                          const nextType = val as "expense" | "income";
                          const firstCat =
                            categories.find((c) => c.flow_type === nextType)?.id ?? "";
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, type: nextType, categoryId: firstCat } : r
                            )
                          );
                        }}
                        options={[
                          { value: "expense", label: "Pengeluaran" },
                          { value: "income", label: "Pemasukan" },
                        ]}
                        className="min-w-[130px]"
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <SelectField
                        size="sm"
                        ariaLabel="Kategori baris impor"
                        value={row.categoryId}
                        onValueChange={(val) =>
                          setRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, categoryId: val } : r
                            )
                          )
                        }
                        placeholder="Pilih Kategori"
                        options={categories
                          .filter((c) => c.flow_type === row.type)
                          .map((c) => ({ value: c.id, label: c.name }))}
                        className="min-w-[170px]"
                      />
                    </td>
                    <td
                      className={`py-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                        row.type === "income" ? "text-[var(--income)]" : "text-[var(--expense)]"
                      }`}
                    >
                      {row.type === "income" ? "+" : "-"}
                      {formatIDR(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
