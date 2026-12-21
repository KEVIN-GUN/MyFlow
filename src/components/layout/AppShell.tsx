"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  CreditCard,
  FileSpreadsheet,
  Home,
  LogIn,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Plus,
  ReceiptText,
  Repeat,
  Settings,
  Sparkles,
  Sun,
  Target,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { createClient } from "@/lib/supabase/client";
import { clearBrowserDemoCookies, DEMO_USER_EMAIL } from "@/lib/local/config";
import { cn } from "@/lib/utils";
import type { Profile } from "@/types/database";

const DESKTOP_NAV = [
  { href: "/dashboard", label: "Beranda", icon: Home },
  { href: "/transactions", label: "Transaksi", icon: ReceiptText },
  { href: "/budget", label: "Anggaran", icon: PieChart },
  { href: "/goals", label: "Target Tabungan", icon: Target },
  { href: "/reports", label: "Laporan", icon: BarChart3 },
  { href: "/accounts", label: "Rekening", icon: CreditCard },
  { href: "/recurring", label: "Transaksi Berulang", icon: Repeat },
  { href: "/transactions/import", label: "Impor Mutasi", icon: FileSpreadsheet },
];

const MOBILE_NAV = [
  { href: "/dashboard", label: "Beranda", icon: Home },
  { href: "/transactions", label: "Transaksi", icon: ReceiptText },
  { href: "/transactions/new", label: "Catat", icon: Plus, isFab: true },
  { href: "/budget", label: "Anggaran", icon: PieChart },
  { href: "/accounts", label: "Rekening", icon: CreditCard },
];

function ThemeIconSwap({ isDark }: { isDark: boolean }) {
  return (
    <span
      className="relative flex h-[18px] w-[18px] shrink-0 items-center justify-center"
      aria-hidden="true"
    >
      <Sun
        strokeWidth={1.75}
        className={cn(
          "absolute h-[17px] w-[17px] transition-[opacity,transform] duration-[var(--dur-short)] ease-[var(--ease-out)]",
          isDark
            ? "scale-100 rotate-0 opacity-100"
            : "scale-75 -rotate-45 opacity-0"
        )}
      />
      <Moon
        strokeWidth={1.75}
        className={cn(
          "absolute h-[17px] w-[17px] transition-[opacity,transform] duration-[var(--dur-short)] ease-[var(--ease-out)]",
          isDark
            ? "scale-75 rotate-45 opacity-0"
            : "scale-100 rotate-0 opacity-100"
        )}
      />
    </span>
  );
}

export function AppShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [exitingDemo, setExitingDemo] = useState(false);
  const { resolvedTheme, toggleThemeWithTransition } = useTheme();
  const isDark = resolvedTheme === "dark";
  const isDemoProfile = profile.email === DEMO_USER_EMAIL;

  async function handleExitDemo() {
    setExitingDemo(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      clearBrowserDemoCookies();
      router.push("/auth/login");
      router.refresh();
    } finally {
      setExitingDemo(false);
    }
  }

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  function handleQuickThemeToggle(e: React.MouseEvent<HTMLButtonElement>) {
    toggleThemeWithTransition(isDark ? "light" : "dark", e);
  }

  return (
    <div className="flex min-h-screen bg-[var(--surface)] text-[var(--foreground)]">
      {/* Desktop Sidebar (PC Mode >= lg) — width snaps cleanly without layout animation */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface-card)] lg:flex",
          collapsed ? "w-[72px]" : "w-64"
        )}
      >
        <div
          className={cn(
            "flex h-16 items-center border-b border-[var(--border)] px-4",
            collapsed ? "justify-center px-2" : "justify-between"
          )}
        >
          <Link
            href="/dashboard"
            aria-label="MyFlow Beranda"
            className="flex items-center gap-2.5 overflow-hidden rounded-lg"
          >
            <BrandLogo size={34} className="shrink-0" />
            {!collapsed && (
              <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[var(--foreground)]">
                MyFlow
              </span>
            )}
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Ciutkan sidebar"
              title="Ciutkan sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--foreground-subtle)] transition-[background-color,color] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
            >
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center pt-2.5">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Lebarkan sidebar"
              title="Lebarkan sidebar"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--foreground-subtle)] transition-[background-color,color] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
            >
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        )}

        <div className="p-3">
          <Link
            href="/transactions/new"
            title={collapsed ? "Catat Transaksi" : undefined}
            aria-label={collapsed ? "Catat Transaksi" : undefined}
            className={cn(
              "flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] font-medium text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] ease-[var(--ease-out)] hover:bg-[var(--primary-hover)] active:scale-[0.98]",
              collapsed ? "px-0" : "px-4"
            )}
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
            {!collapsed && <span className="text-sm">Catat Transaksi</span>}
          </Link>
        </div>

        <nav
          className="flex-1 space-y-0.5 overflow-y-auto px-3 py-1"
          aria-label="Menu utama"
        >
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm transition-[background-color,color] duration-[var(--dur-micro)]",
                  active
                    ? "bg-[var(--primary-soft)] font-medium text-[var(--primary)]"
                    : "font-normal text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]",
                  collapsed && "justify-center px-0"
                )}
              >
                {active && !collapsed && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[var(--primary)]"
                  />
                )}
                <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.75} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-0.5 border-t border-[var(--border)] p-3">
          <button
            type="button"
            onClick={handleQuickThemeToggle}
            aria-label={isDark ? "Beralih ke Mode Terang" : "Beralih ke Mode Gelap"}
            title={isDark ? "Mode Terang" : "Mode Gelap"}
            className={cn(
              "flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-normal text-[var(--foreground-muted)] transition-[background-color,color,transform] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] active:scale-[0.98]",
              collapsed && "justify-center px-0"
            )}
          >
            <ThemeIconSwap isDark={isDark} />
            {!collapsed && (
              <span className="truncate">
                {isDark ? "Mode Terang" : "Mode Gelap"}
              </span>
            )}
          </button>

          <Link
            href="/settings"
            title={collapsed ? "Pengaturan" : undefined}
            aria-current={isActive("/settings") ? "page" : undefined}
            className={cn(
              "relative flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm transition-[background-color,color] duration-[var(--dur-micro)]",
              isActive("/settings")
                ? "bg-[var(--primary-soft)] font-medium text-[var(--primary)]"
                : "font-normal text-[var(--foreground-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]",
              collapsed && "justify-center px-0"
            )}
          >
            {isActive("/settings") && !collapsed && (
              <span
                aria-hidden="true"
                className="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[var(--primary)]"
              />
            )}
            <Settings className="h-[17px] w-[17px] shrink-0" strokeWidth={1.75} />
            {!collapsed && <span>Pengaturan</span>}
          </Link>

          {!collapsed && (
            <div className="mt-2 border-t border-[var(--border)] px-2 pt-3">
              <p className="truncate text-xs font-medium text-[var(--foreground)]">
                {profile.full_name || "Pengguna"}
              </p>
              <p className="truncate text-[11px] text-[var(--foreground-subtle)]">
                {profile.email}
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar (< lg) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--surface-card)] px-4 lg:hidden">
          <Link href="/dashboard" className="flex items-center gap-2 rounded-lg">
            <BrandLogo size={30} className="shrink-0" />
            <span className="font-display text-base font-semibold tracking-[-0.02em]">
              MyFlow
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleQuickThemeToggle}
              aria-label={isDark ? "Beralih ke mode terang" : "Beralih ke mode gelap"}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--foreground-muted)] transition-[background-color,color,transform] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] active:scale-95"
            >
              <ThemeIconSwap isDark={isDark} />
            </button>
            <Link
              href="/reports"
              aria-label="Laporan"
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-xl transition-[background-color,color] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]",
                isActive("/reports")
                  ? "bg-[var(--primary-soft)] text-[var(--primary)]"
                  : "text-[var(--foreground-muted)]"
              )}
            >
              <BarChart3 className="h-[19px] w-[19px]" strokeWidth={1.75} />
            </Link>
            <Link
              href="/settings"
              aria-label="Pengaturan"
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-xl transition-[background-color,color] duration-[var(--dur-micro)] hover:bg-[var(--surface-subtle)]",
                isActive("/settings")
                  ? "bg-[var(--primary-soft)] text-[var(--primary)]"
                  : "text-[var(--foreground-muted)]"
              )}
            >
              <Settings className="h-[19px] w-[19px]" strokeWidth={1.75} />
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-safe sm:px-6 lg:px-8 lg:py-8 lg:pb-10">
          {isDemoProfile && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-[var(--foreground)]">
                <Sparkles className="h-4 w-4 shrink-0 text-[var(--primary)]" strokeWidth={1.75} />
                <span>
                  <strong className="font-semibold text-[var(--primary)]">Mode Demo Aktif</strong>
                  <span className="mx-1.5 text-[var(--border-strong)]">|</span>
                  <span className="text-[var(--foreground-muted)]">
                    Jelajahi data contoh 4 bulan terakhir. Perubahan di sini tidak memengaruhi akun asli.
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={handleExitDemo}
                disabled={exitingDemo}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 text-xs font-semibold text-[var(--primary-foreground)] transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-50"
              >
                <LogIn className="h-3.5 w-3.5" strokeWidth={1.75} />
                {exitingDemo ? "Mengalihkan..." : "Masuk Akun Asli"}
              </button>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (< lg) */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-[var(--border)] bg-[var(--surface-card)] lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto flex h-16 max-w-lg items-center justify-around px-2">
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);

            if (item.isFab) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label="Catat transaksi"
                  className="mf-float -mt-5 flex h-13 w-13 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] transition-[background-color,transform] duration-[var(--dur-micro)] ease-[var(--ease-out)] hover:bg-[var(--primary-hover)] active:scale-95"
                >
                  <Icon className="h-6 w-6" strokeWidth={2} />
                </Link>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] transition-colors duration-[var(--dur-micro)]",
                  active
                    ? "font-semibold text-[var(--primary)]"
                    : "font-medium text-[var(--foreground-subtle)] hover:text-[var(--foreground)]"
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-[2px] w-5 rounded-full bg-[var(--primary)]"
                  />
                )}
                <Icon className="h-5 w-5" strokeWidth={1.75} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
