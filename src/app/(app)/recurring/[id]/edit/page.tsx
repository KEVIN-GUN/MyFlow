"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { SelectField } from "@/components/ui/SelectField";
import type { Account, Category, RecurringFrequency, RecurringSchedule } from "@/types/database";

export default function EditRecurringPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [txType, setTxType] = useState<"expense" | "income" | "transfer">("expense");
  const [amount, setAmount] = useState("0");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [frequency, setFrequency] = useState<RecurringFrequency>("monthly");
  const [intervalCount, setIntervalCount] = useState("1");
  const [nextDueDate, setNextDueDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [autoCreate, setAutoCreate] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [merchant, setMerchant] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const [{ data: sched }, { data: accs }, { data: cats }] = await Promise.all([
        supabase.from("recurring_schedules").select("*").eq("id", id).single(),
        supabase.from("accounts").select("*").eq("is_archived", false),
        supabase.from("categories").select("*").order("name"),
      ]);

      setAccounts((accs as Account[]) ?? []);
      setCategories((cats as Category[]) ?? []);

      if (sched) {
        const s = sched as RecurringSchedule;
        setName(s.name);
        setTxType(s.transaction_type);
        setAmount(String(s.amount));
        setAccountId(s.account_id);
        setCategoryId(s.category_id ?? "");
        setFrequency(s.frequency);
        setIntervalCount(String(s.interval_count));
        setNextDueDate(s.next_due_date);
        setEndDate(s.end_date ?? "");
        setAutoCreate(s.auto_create);
        setIsActive(s.is_active);
        setMerchant(s.merchant ?? "");
        setNotes(s.notes ?? "");
      }
      setLoading(false);
    }
    load();
  }, [id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("recurring_schedules")
        .update({
          name: name.trim(),
          transaction_type: txType,
          amount: Number(amount),
          account_id: accountId,
          category_id: txType !== "transfer" ? categoryId || null : null,
          frequency,
          interval_count: Math.max(1, Number(intervalCount) || 1),
          next_due_date: nextDueDate,
          end_date: endDate || null,
          auto_create: autoCreate,
          is_active: isActive,
          merchant: merchant.trim() || null,
          notes: notes.trim() || null,
        })
        .eq("id", id);

      if (error) {
        toast.error(error.message);
        return;
      }

      toast.success("Jadwal berulang diperbarui.");
      router.push("/recurring");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-sm text-[var(--foreground-muted)]">Memuat jadwal...</p>;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center gap-3">
        <Link
          href="/recurring"
          aria-label="Kembali"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-card)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
          Ubah Transaksi Berulang
        </h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mf-card space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6"
      >
        <div>
          <label className="mb-1.5 block text-sm font-medium">Nama Jadwal</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium">Jenis</label>
            <SelectField
              ariaLabel="Jenis transaksi"
              value={txType}
              onValueChange={(v) => setTxType(v as "expense" | "income" | "transfer")}
              options={[
                { value: "expense", label: "Pengeluaran" },
                { value: "income", label: "Pemasukan" },
                { value: "transfer", label: "Transfer" },
              ]}
              className="w-full"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Nominal (Rp)</label>
            <input
              type="number"
              required
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium">Rekening</label>
            <SelectField
              ariaLabel="Rekening"
              value={accountId}
              onValueChange={setAccountId}
              placeholder="Pilih Rekening"
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              className="w-full"
            />
          </div>
          {txType !== "transfer" && (
            <div>
              <label className="mb-1.5 block text-sm font-medium">Kategori</label>
              <SelectField
                ariaLabel="Kategori"
                value={categoryId}
                onValueChange={setCategoryId}
                options={[
                  { value: "", label: "Tanpa Kategori" },
                  ...categories
                    .filter((c) => c.flow_type === txType)
                    .map((c) => ({ value: c.id, label: c.name })),
                ]}
                className="w-full"
              />
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium">Frekuensi</label>
            <SelectField
              ariaLabel="Frekuensi"
              value={frequency}
              onValueChange={(v) => setFrequency(v as RecurringFrequency)}
              options={[
                { value: "daily", label: "Harian" },
                { value: "weekly", label: "Mingguan" },
                { value: "monthly", label: "Bulanan" },
                { value: "yearly", label: "Tahunan" },
              ]}
              className="w-full"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Setiap (Interval)</label>
            <input
              type="number"
              min="1"
              value={intervalCount}
              onChange={(e) => setIntervalCount(e.target.value)}
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium">Jatuh Tempo Berikutnya</label>
            <input
              type="date"
              required
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Tanggal Berakhir (Opsional)</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={autoCreate}
              onChange={(e) => setAutoCreate(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--primary)]"
            />
            <span>Buat otomatis saat jatuh tempo</span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--primary)]"
            />
            <span>Jadwal aktif</span>
          </label>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-11 flex-1 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)]"
          >
            {saving ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
          <Link
            href="/recurring"
            className="flex h-11 items-center justify-center rounded-xl border border-[var(--border)] px-5 text-sm font-medium text-[var(--foreground-muted)]"
          >
            Batal
          </Link>
        </div>
      </form>
    </div>
  );
}
