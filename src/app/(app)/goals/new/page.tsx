"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { SelectField } from "@/components/ui/SelectField";
import type { Account } from "@/types/database";

export default function NewGoalPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [linkedAccountId, setLinkedAccountId] = useState("");
  const [icon, setIcon] = useState("piggy-bank");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data } = await supabase
        .from("accounts")
        .select("*")
        .eq("is_archived", false)
        .order("created_at");
      setAccounts((data as Account[]) ?? []);
    }
    load();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const target = Number(targetAmount);
    if (!name.trim() || !target || target <= 0) {
      toast.error("Masukkan nama dan nominal target yang valid.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase.from("savings_goals").insert({
        user_id: user.id,
        name: name.trim(),
        target_amount: target,
        target_date: targetDate || null,
        linked_account_id: linkedAccountId || null,
        icon,
        status: "active",
        notes: notes.trim() || null,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      toast.success("Target tabungan berhasil dibuat.");
      router.push("/goals");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/goals"
          aria-label="Kembali"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-card)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
          Tambah Target
        </h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mf-card space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6"
      >
        <div>
          <label className="mb-1.5 block text-sm font-medium">Nama Target</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Misal: Dana darurat"
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium">Nominal Target (Rp)</label>
            <input
              type="number"
              required
              min="1"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder="0"
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Target Tanggal (Opsional)</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Rekening Terkait</label>
          <SelectField
            ariaLabel="Rekening terkait"
            value={linkedAccountId}
            onValueChange={setLinkedAccountId}
            options={[
              { value: "", label: "Tanpa Rekening" },
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
            ]}
            className="h-11 w-full"
          />
          <p className="mt-1 text-xs text-[var(--foreground-subtle)]">
            Hanya penanda, tidak memindahkan saldo rekening.
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Ikon</label>
          <SelectField
            ariaLabel="Ikon target"
            value={icon}
            onValueChange={setIcon}
            options={[
              { value: "piggy-bank", label: "Celengan" },
              { value: "target", label: "Target" },
              { value: "plane", label: "Liburan" },
              { value: "graduation-cap", label: "Pendidikan" },
              { value: "home", label: "Rumah" },
              { value: "gift", label: "Hadiah" },
            ]}
            className="h-11 w-full"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Catatan (Opsional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-11 flex-1 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)]"
          >
            {saving ? "Menyimpan..." : "Tambah Target"}
          </button>
          <Link
            href="/goals"
            className="flex h-11 items-center justify-center rounded-xl border border-[var(--border)] px-5 text-sm font-medium text-[var(--foreground-muted)]"
          >
            Batal
          </Link>
        </div>
      </form>
    </div>
  );
}
