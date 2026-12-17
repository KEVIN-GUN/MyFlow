"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { SelectField } from "@/components/ui/SelectField";
import { toISODate } from "@/lib/utils";
import type { Category } from "@/types/database";

export default function NewBudgetItemPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const month = searchParams.get("month") || toISODate(new Date()).slice(0, 7);

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [periodType, setPeriodType] = useState<"monthly" | "14d">("monthly");
  const [startDate, setStartDate] = useState(toISODate(new Date()));
  const [limitAmount, setLimitAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data } = await supabase
        .from("categories")
        .select("*")
        .eq("flow_type", "expense")
        .order("name");
      const list = (data as Category[]) ?? [];
      setCategories(list);
      if (list[0]) setCategoryId(list[0].id);
    }
    load();
  }, []);

  function computeEndDate(startYMD: string): string {
    const [y, m, d] = startYMD.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 13));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
      dt.getUTCDate()
    ).padStart(2, "0")}`;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const limit = Number(limitAmount);
    if (!categoryId || !limit || limit <= 0) {
      toast.error("Pilih kategori dan masukkan batas nominal yang valid.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      if (periodType === "monthly") {
        const { error } = await supabase.from("budget_items").insert({
          user_id: user.id,
          category_id: categoryId,
          cycle_month: month,
          limit_amount: limit,
          notes: notes.trim() || null,
        });
        if (error) {
          toast.error(error.message);
          return;
        }
      } else {
        const { error } = await supabase.from("budget_cycles").insert({
          user_id: user.id,
          category_id: categoryId,
          start_date: startDate,
          end_date: computeEndDate(startDate),
          limit_amount: limit,
          notes: notes.trim() || null,
        });
        if (error) {
          toast.error(error.message);
          return;
        }
      }

      toast.success("Anggaran berhasil ditambahkan.");
      router.push(`/budget?month=${month}`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href={`/budget?month=${month}`}
          aria-label="Kembali"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-card)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
          Tambah Anggaran
        </h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mf-card space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6"
      >
        <div>
          <label className="mb-1.5 block text-sm font-medium">Kategori Pengeluaran</label>
          <SelectField
            ariaLabel="Kategori pengeluaran"
            value={categoryId}
            onValueChange={setCategoryId}
            placeholder="Pilih Kategori"
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            className="h-11 w-full"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Periode Anggaran</label>
          <SelectField
            ariaLabel="Periode anggaran"
            value={periodType}
            onValueChange={(v) => setPeriodType(v as "monthly" | "14d")}
            options={[
              { value: "monthly", label: `Bulanan (${month})` },
              { value: "14d", label: "Setiap 14 Hari" },
            ]}
            className="h-11 w-full"
          />
        </div>

        {periodType === "14d" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Tanggal Mulai</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Tanggal Akhir (Otomatis)</label>
              <input
                type="date"
                readOnly
                value={computeEndDate(startDate)}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 text-sm text-[var(--foreground-muted)]"
              />
            </div>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-medium">
            {periodType === "monthly" ? "Batas per Bulan (Rp)" : "Batas per 14 Hari (Rp)"}
          </label>
          <input
            type="number"
            required
            min="1"
            value={limitAmount}
            onChange={(e) => setLimitAmount(e.target.value)}
            placeholder="Masukkan nominal anggaran"
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm tabular-nums"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Catatan (Opsional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Keterangan tambahan"
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-11 flex-1 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
          >
            {saving ? "Menyimpan..." : "Tambah Anggaran"}
          </button>
          <Link
            href={`/budget?month=${month}`}
            className="flex h-11 items-center justify-center rounded-xl border border-[var(--border)] px-5 text-sm font-medium text-[var(--foreground-muted)]"
          >
            Batal
          </Link>
        </div>
      </form>
    </div>
  );
}
