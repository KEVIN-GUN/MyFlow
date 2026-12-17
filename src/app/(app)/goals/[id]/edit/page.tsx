"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { SelectField } from "@/components/ui/SelectField";
import type { Account, GoalStatus, SavingsGoal } from "@/types/database";

export default function EditGoalPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [linkedAccountId, setLinkedAccountId] = useState("");
  const [status, setStatus] = useState<GoalStatus>("active");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const [{ data: goal }, { data: accs }] = await Promise.all([
        supabase.from("savings_goals").select("*").eq("id", id).single(),
        supabase.from("accounts").select("*").eq("is_archived", false),
      ]);
      setAccounts((accs as Account[]) ?? []);
      if (goal) {
        const g = goal as SavingsGoal;
        setName(g.name);
        setTargetAmount(String(g.target_amount));
        setTargetDate(g.target_date ?? "");
        setLinkedAccountId(g.linked_account_id ?? "");
        setStatus(g.status);
        setNotes(g.notes ?? "");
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
        .from("savings_goals")
        .update({
          name: name.trim(),
          target_amount: Number(targetAmount),
          target_date: targetDate || null,
          linked_account_id: linkedAccountId || null,
          status,
          notes: notes.trim() || null,
        })
        .eq("id", id);

      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Target tabungan diperbarui.");
      router.push(`/goals/${id}`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-sm text-[var(--foreground-muted)]">Memuat target...</p>;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href={`/goals/${id}`}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-card)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
          Ubah Target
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
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Target Tanggal</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium">Rekening Penanda</label>
            <SelectField
              ariaLabel="Rekening penanda"
              value={linkedAccountId}
              onValueChange={setLinkedAccountId}
              options={[
                { value: "", label: "Tanpa Rekening" },
                ...accounts.map((a) => ({ value: a.id, label: a.name })),
              ]}
              className="h-11 w-full"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Status</label>
            <SelectField
              ariaLabel="Status target"
              value={status}
              onValueChange={(v) => setStatus(v as GoalStatus)}
              options={[
                { value: "active", label: "Aktif" },
                { value: "achieved", label: "Tercapai" },
                { value: "archived", label: "Arsip" },
              ]}
              className="h-11 w-full"
            />
          </div>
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
