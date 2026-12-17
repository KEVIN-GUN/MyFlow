"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  ChevronRight,
  Download,
  FileSpreadsheet,
  LogOut,
  Monitor,
  Moon,
  Repeat,
  Sun,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useTheme } from "@/components/ThemeProvider";
import type { Profile, ThemeMode } from "@/types/database";

const THEME_OPTIONS = [
  { id: "light", label: "Terang", icon: Sun },
  { id: "dark", label: "Gelap", icon: Moon },
  { id: "system", label: "Sistem", icon: Monitor },
] as const;

export default function SettingsPage() {
  const router = useRouter();
  const { theme, toggleThemeWithTransition } = useTheme();
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .single();
        if (data) setProfile(data as Profile);
      }
    }
    load();
  }, []);

  async function handleThemeChange(
    mode: ThemeMode,
    event: React.MouseEvent<HTMLButtonElement>
  ) {
    toggleThemeWithTransition(mode, event);
    if (profile) {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ theme: mode })
        .eq("id", profile.id);
      if (error) {
        toast.error("Gagal menyimpan preferensi tema.");
      }
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/auth/login");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="mf-enter" style={{ "--stagger": 0 } as React.CSSProperties}>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
          Pengaturan
        </h1>
        <p className="mt-1 text-sm text-[var(--foreground-muted)]">
          Kelola akun, tampilan, siklus anggaran, dan ekspor data.
        </p>
      </div>

      {/* Account Info */}
      <section
        className="mf-card mf-enter rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5"
        style={{ "--stagger": 1 } as React.CSSProperties}
      >
        <p className="text-xs font-medium text-[var(--foreground-subtle)]">
          Akun Aktif
        </p>
        <p className="mt-1 font-display text-base font-semibold">
          {profile?.full_name || "Pengguna MyFlow"}
        </p>
        <p className="mt-0.5 text-sm text-[var(--foreground-muted)]">
          {profile?.email}
        </p>
      </section>

      {/* Theme Selector with Radial View Transitions */}
      <section
        className="mf-card mf-enter rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5"
        style={{ "--stagger": 2 } as React.CSSProperties}
      >
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            Tema Tampilan
          </h2>
          <p className="mt-0.5 text-xs text-[var(--foreground-subtle)]">
            Pilih mode terang, gelap, atau ikuti preferensi sistem perangkat.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Tema tampilan"
          className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--surface-subtle)] p-1"
        >
          {THEME_OPTIONS.map((item) => {
            const Icon = item.icon;
            const active = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={(e) => handleThemeChange(item.id, e)}
                className={`flex h-10 items-center justify-center gap-2 rounded-lg text-xs font-medium transition-[background-color,color,transform] duration-[var(--dur-micro)] ease-[var(--ease-out)] active:scale-[0.98] ${
                  active
                    ? "mf-card bg-[var(--surface-card)] font-semibold text-[var(--foreground)]"
                    : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Features & Config Links */}
      <section
        className="mf-card mf-enter divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-card)]"
        style={{ "--stagger": 3 } as React.CSSProperties}
      >
        <Link
          href="/settings/income-date"
          className="flex min-h-[56px] items-center justify-between px-5 py-3.5 transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
        >
          <div className="flex items-center gap-3">
            <CalendarDays
              className="h-4 w-4 shrink-0 text-[var(--primary)]"
              strokeWidth={1.75}
            />
            <div>
              <p className="text-sm font-medium">Tanggal Gajian</p>
              <p className="text-xs text-[var(--foreground-subtle)]">
                Saat ini dimulai setiap tanggal {profile?.budget_start_day ?? 1}
              </p>
            </div>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-[var(--foreground-subtle)]"
            strokeWidth={1.75}
          />
        </Link>

        <Link
          href="/reports"
          className="flex min-h-[52px] items-center justify-between px-5 py-3.5 transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
        >
          <div className="flex items-center gap-3">
            <BarChart3
              className="h-4 w-4 shrink-0 text-[var(--primary)]"
              strokeWidth={1.75}
            />
            <span className="text-sm font-medium">Laporan & Analitik</span>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-[var(--foreground-subtle)]"
            strokeWidth={1.75}
          />
        </Link>

        <Link
          href="/recurring"
          className="flex min-h-[52px] items-center justify-between px-5 py-3.5 transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
        >
          <div className="flex items-center gap-3">
            <Repeat
              className="h-4 w-4 shrink-0 text-[var(--primary)]"
              strokeWidth={1.75}
            />
            <span className="text-sm font-medium">Transaksi Berulang</span>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-[var(--foreground-subtle)]"
            strokeWidth={1.75}
          />
        </Link>

        <Link
          href="/transactions/import"
          className="flex min-h-[52px] items-center justify-between px-5 py-3.5 transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
        >
          <div className="flex items-center gap-3">
            <FileSpreadsheet
              className="h-4 w-4 shrink-0 text-[var(--primary)]"
              strokeWidth={1.75}
            />
            <span className="text-sm font-medium">
              Impor Mutasi Bank (PDF / Excel)
            </span>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-[var(--foreground-subtle)]"
            strokeWidth={1.75}
          />
        </Link>

        <a
          href="/api/export/transactions"
          className="flex min-h-[56px] items-center justify-between px-5 py-3.5 transition-colors duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]"
        >
          <div className="flex items-center gap-3">
            <Download
              className="h-4 w-4 shrink-0 text-[var(--primary)]"
              strokeWidth={1.75}
            />
            <div>
              <p className="text-sm font-medium">Ekspor Transaksi (.xlsx)</p>
              <p className="text-xs text-[var(--foreground-subtle)]">
                Unduh buku kas dan ringkasan laporan dalam format Excel
              </p>
            </div>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-[var(--foreground-subtle)]"
            strokeWidth={1.75}
          />
        </a>
      </section>

      <button
        type="button"
        onClick={handleSignOut}
        className="mf-card flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] text-sm font-medium text-[var(--expense)] transition-[background-color,transform] duration-[var(--dur-micro)] hover:bg-[var(--expense-soft)] active:scale-[0.99]"
      >
        <LogOut className="h-4 w-4" strokeWidth={1.75} />
        Keluar
      </button>
    </div>
  );
}
