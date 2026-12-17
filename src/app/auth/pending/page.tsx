"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, LogOut, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { isLocalMode } from "@/lib/local/config";
import { approveCurrentLocalAccount } from "@/lib/local/browser-client";

export default function PendingApprovalPage() {
  const router = useRouter();
  const localMode = isLocalMode();
  const [checking, setChecking] = useState(false);
  const [approving, setApproving] = useState(false);

  async function handleRefreshStatus() {
    setChecking(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/auth/login");
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_approved")
        .eq("id", user.id)
        .maybeSingle();

      if (profile?.is_approved) {
        toast.success("Akun sudah disetujui! Mengalihkan ke Beranda...");
        router.push("/dashboard");
        router.refresh();
      } else {
        toast.info("Akun masih menunggu persetujuan admin.");
      }
    } finally {
      setChecking(false);
    }
  }

  async function handleApproveLocalNow() {
    setApproving(true);
    try {
      const res = await approveCurrentLocalAccount();
      if (!res.approved || res.error) {
        toast.error(res.error?.message || "Gagal menyetujui akun lokal.");
        return;
      }
      toast.success("Akun lokal disetujui! Membuka Beranda...");
      router.push("/dashboard");
      router.refresh();
    } finally {
      setApproving(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/auth/login");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--surface)] px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 text-center shadow-xs sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--warning-soft)] text-[var(--warning)]">
          <Clock className="h-6 w-6" />
        </div>
        <h1 className="font-display text-xl font-bold">Menunggu Persetujuan Admin</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--foreground-muted)]">
          Akun kamu sudah terdaftar, tetapi akses ke MyFlow masih menunggu aktivasi manual dari pemilik aplikasi.
        </p>

        {localMode && (
          <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] p-3.5 text-left">
            <p className="text-xs leading-relaxed text-[var(--foreground-muted)]">
              Kamu sedang menjalankan MyFlow di Mode Lokal. Gunakan pintasan di bawah untuk mensimulasikan persetujuan admin.
            </p>
            <button
              type="button"
              onClick={handleApproveLocalNow}
              disabled={approving}
              className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {approving ? "Menyetujui..." : "Mode Lokal: Setujui akun sekarang"}
            </button>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={handleRefreshStatus}
            disabled={checking}
            className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-50 ${
              localMode
                ? "border border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                : "bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
            }`}
          >
            <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
            Cek Status
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-4 text-sm font-medium text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)]"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </section>
    </main>
  );
}
