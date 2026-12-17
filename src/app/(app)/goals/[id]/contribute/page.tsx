"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { toISODate } from "@/lib/utils";

export default function ContributeGoalPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(toISODate(new Date()));
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const num = Number(amount);
    if (!num || num <= 0) {
      toast.error("Masukkan nominal kontribusi yang valid.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase.from("goal_contributions").insert({
        user_id: user.id,
        goal_id: id,
        amount: num,
        contributed_at: date,
        notes: notes.trim() || null,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      toast.success("Kontribusi berhasil dicatat.");
      router.push(`/goals/${id}`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href={`/goals/${id}`}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-card)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-display text-2xl font-bold">Tambah Kontribusi</h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6"
      >
        <div>
          <label className="mb-1.5 block text-sm font-medium">Nominal (Rp)</label>
          <input
            type="number"
            required
            min="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm tabular-nums"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Tanggal</label>
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Catatan (Opsional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Misal: Sisihan gaji Desember"
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-11 flex-1 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)]"
          >
            {saving ? "Menyimpan..." : "Tambah Kontribusi"}
          </button>
          <Link
            href={`/goals/${id}`}
            className="flex h-11 items-center justify-center rounded-xl border border-[var(--border)] px-5 text-sm font-medium text-[var(--foreground-muted)]"
          >
            Batal
          </Link>
        </div>
      </form>
    </div>
  );
}
