"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { SelectField } from "@/components/ui/SelectField";
import { ACCOUNT_TYPE_LABELS } from "@/lib/utils";
import type { AccountType } from "@/types/database";

export default function NewAccountPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("bank");
  const [initialBalance, setInitialBalance] = useState("0");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const numericBalance = Number(initialBalance.replace(",", ".")) || 0;

      const { error } = await supabase.from("accounts").insert({
        user_id: user.id,
        name: name.trim(),
        type,
        initial_balance: numericBalance,
        current_balance: numericBalance,
        include_in_net_worth: true,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      toast.success("Rekening berhasil ditambahkan.");
      router.push("/accounts");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/accounts"
          aria-label="Kembali"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-card)] hover:bg-[var(--surface-subtle)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
          Tambah Rekening
        </h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mf-card space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6"
      >
        <div>
          <label htmlFor="acc-name" className="mb-1.5 block text-sm font-medium">
            Nama Rekening
          </label>
          <input
            id="acc-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Misal: BCA, GoPay, Dompet Tunai"
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm"
          />
        </div>

        <div>
          <label htmlFor="acc-type" className="mb-1.5 block text-sm font-medium">
            Jenis Rekening
          </label>
          <SelectField
            id="acc-type"
            value={type}
            onValueChange={(v) => setType(v as AccountType)}
            options={Object.entries(ACCOUNT_TYPE_LABELS).map(([val, label]) => ({
              value: val,
              label,
            }))}
            className="h-11 w-full"
          />
        </div>

        <div>
          <label htmlFor="acc-balance" className="mb-1.5 block text-sm font-medium">
            Saldo Awal (Rp)
          </label>
          <input
            id="acc-balance"
            type="number"
            step="0.01"
            value={initialBalance}
            onChange={(e) => setInitialBalance(e.target.value)}
            placeholder="0"
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm tabular-nums"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={loading}
            className="h-11 flex-1 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
          >
            {loading ? "Menyimpan..." : "Tambah Rekening"}
          </button>
          <Link
            href="/accounts"
            className="flex h-11 items-center justify-center rounded-xl border border-[var(--border)] px-5 text-sm font-medium text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)]"
          >
            Batal
          </Link>
        </div>
      </form>
    </div>
  );
}
