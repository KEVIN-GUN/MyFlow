"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getPaydayPeriodForDate } from "@/lib/finance/cycles";
import { formatDateID, toISODate } from "@/lib/utils";

export default function IncomeDateSettingsPage() {
  const router = useRouter();
  const [selectedDay, setSelectedDay] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from("profiles")
          .select("budget_start_day")
          .eq("id", user.id)
          .single();
        if (data?.budget_start_day) setSelectedDay(data.budget_start_day);
      }
      setLoading(false);
    }
    load();
  }, []);

  const previewPeriod = getPaydayPeriodForDate(toISODate(new Date()), selectedDay);

  async function handleSave() {
    setSaving(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase
        .from("profiles")
        .update({ budget_start_day: selectedDay })
        .eq("id", user.id);

      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(`Tanggal gajian diatur ke tanggal ${selectedDay}.`);
      router.push("/settings");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/settings"
          aria-label="Kembali"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-card)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
          Tanggal Gajian
        </h1>
      </div>

      <section className="mf-card space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6">
        <div className="rounded-xl bg-[var(--primary-soft)] p-4">
          <p className="text-xs font-medium text-[var(--primary)]">
            Pratinjau Periode Berjalan
          </p>
          <p className="mt-1 font-display text-base font-bold text-[var(--foreground)]">
            {formatDateID(previewPeriod.startDate)} – {formatDateID(previewPeriod.endDate)}
          </p>
        </div>

        {loading ? (
          <p className="text-sm text-[var(--foreground-muted)]">Memuat pengaturan...</p>
        ) : (
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
              const active = selectedDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`flex h-10 items-center justify-center rounded-xl text-sm font-semibold tabular-nums transition-colors ${
                    active
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        )}

        <p className="text-xs leading-relaxed text-[var(--foreground-muted)]">
          Periode bulanan pada Beranda, Anggaran, dan Laporan akan mengikuti tanggal gajian yang kamu pilih. Anggaran 14 hari tetap mengikuti siklusnya sendiri, dan tanggal 29–31 otomatis menyesuaikan hari terakhir bulan pendek.
        </p>

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="h-11 w-full rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
        >
          {saving ? "Menyimpan..." : "Simpan Pengaturan"}
        </button>
      </section>
    </div>
  );
}
