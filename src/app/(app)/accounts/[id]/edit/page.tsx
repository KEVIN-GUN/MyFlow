"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { SelectField } from "@/components/ui/SelectField";
import { AmountInput } from "@/components/ui/AmountInput";
import {
  ACCOUNT_TYPE_LABELS,
  formatAmountInput,
  parseAmountInput,
  toISODate,
} from "@/lib/utils";
import type { Account, AccountType } from "@/types/database";

export default function EditAccountPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("bank");
  const [currentBalance, setCurrentBalance] = useState("");
  const [includeInNetWorth, setIncludeInNetWorth] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data } = await supabase.from("accounts").select("*").eq("id", id).single();
      if (data) {
        const acc = data as Account;
        setAccount(acc);
        setName(acc.name);
        setType(acc.type);
        setCurrentBalance(
          formatAmountInput(Number(acc.current_balance), {
            allowNegative: true,
            allowZero: true,
          })
        );
        setIncludeInNetWorth(acc.include_in_net_worth);
      }
      setLoading(false);
    }
    load();
  }, [id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!account) return;
    setSaving(true);
    try {
      const supabase = createClient();
      const newBalance = parseAmountInput(currentBalance);
      const diff = newBalance - Number(account.current_balance);

      const { error } = await supabase
        .from("accounts")
        .update({
          name: name.trim(),
          type,
          current_balance: newBalance,
          include_in_net_worth: includeInNetWorth,
        })
        .eq("id", account.id);

      if (error) {
        toast.error(error.message);
        return;
      }

      if (Math.abs(diff) > 0.001) {
        await supabase.from("transactions").insert({
          user_id: account.user_id,
          type: "balance_adjustment",
          transaction_date: toISODate(new Date()),
          amount: diff,
          account_id: account.id,
          notes: "Penyesuaian Saldo",
          source: "manual",
        });
      }

      toast.success("Perubahan rekening disimpan.");
      router.push("/accounts");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-[var(--foreground-muted)]">Memuat rekening...</p>;
  }

  if (!account) {
    return <p className="text-sm text-[var(--expense)]">Rekening tidak ditemukan.</p>;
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
          Ubah Rekening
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
            Saldo Saat Ini (Rp)
          </label>
          <AmountInput
            id="acc-balance"
            value={currentBalance}
            onChange={setCurrentBalance}
            placeholder="0"
            allowNegative
          />
          <p className="mt-1.5 text-xs text-[var(--foreground-subtle)]">
            Saldo sudah termasuk seluruh transaksi. Perubahan saldo akan tercatat sebagai Penyesuaian Saldo di riwayat transaksi tanpa menghapus transaksi lama.
          </p>
        </div>

        <label className="flex items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={includeInNetWorth}
            onChange={(e) => setIncludeInNetWorth(e.target.checked)}
            className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary)]"
          />
          <span>Hitung saldo rekening ini dalam Total Saldo Bersih</span>
        </label>

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-11 flex-1 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
          >
            {saving ? "Menyimpan..." : "Simpan Perubahan"}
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
