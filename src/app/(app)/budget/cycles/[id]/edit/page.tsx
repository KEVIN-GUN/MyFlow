"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

export default function Edit14DayCyclePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const month = searchParams.get("month") || "";

  const [categoryName, setCategoryName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [limitAmount, setLimitAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data } = await supabase
        .from("budget_cycles")
        .select("*, category:categories(name)")
        .eq("id", id)
        .single();
      if (data) {
        setCategoryName((data.category as { name?: string })?.name ?? "Kategori");
        setStartDate(data.start_date);
        setLimitAmount(String(data.limit_amount));
        setNotes(data.notes ?? "");
      }
      setLoading(false);
    }
    load();
  }, [id]);

  function computeEndDate(startYMD: string): string {
    if (!startYMD) return "";
    const [y, m, d] = startYMD.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 13));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
      dt.getUTCDate()
    ).padStart(2, "0")}`;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("budget_cycles")
        .update({
          start_date: startDate,
          end_date: computeEndDate(startDate),
          limit_amount: Number(limitAmount),
          notes: notes.trim() || null,
        })
        .eq("id", id);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Anggaran siklus 14 hari diperbarui.");
      router.push(month ? `/budget?month=${month}` : "/budget");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-sm text-[var(--foreground-muted)]">Memuat anggaran...</p>;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center gap-3">
        <Link
          href={month ? `/budget?month=${month}` : "/budget"}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-card)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
          Ubah Siklus 14 Hari ({categoryName})
        </h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mf-card space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium">Tanggal Mulai</label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Tanggal Akhir</label>
            <input
              type="date"
              readOnly
              value={computeEndDate(startDate)}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 text-sm text-[var(--foreground-muted)]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Batas per 14 Hari (Rp)</label>
          <input
            type="number"
            required
            min="1"
            value={limitAmount}
            onChange={(e) => setLimitAmount(e.target.value)}
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm tabular-nums"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Catatan</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="h-11 w-full rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)]"
        >
          {saving ? "Menyimpan..." : "Simpan Perubahan"}
        </button>
      </form>
    </div>
  );
}
