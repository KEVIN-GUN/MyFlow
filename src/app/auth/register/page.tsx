"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail, User } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { clearBrowserDemoCookies, isLocalMode } from "@/lib/local/config";
import { BrandLogo } from "@/components/ui/BrandLogo";

export default function RegisterPage() {
  const router = useRouter();
  const localMode = isLocalMode();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      clearBrowserDemoCookies();
      const supabase = createClient();
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
        },
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Pendaftaran berhasil! Akun kamu menunggu persetujuan admin.");
      router.push("/auth/pending");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--surface)] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center gap-3">
          <BrandLogo size={40} className="shrink-0" />
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight">MyFlow</h1>
            <p className="text-xs text-[var(--foreground-subtle)]">
              Pendaftaran akun baru
            </p>
          </div>
        </div>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-xs sm:p-8">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold">Daftar Akun</h2>
            <p className="mt-1 text-sm text-[var(--foreground-muted)]">
              Setelah mendaftar, admin akan mengaktifkan akunmu sebelum dapat digunakan.
            </p>
          </div>

          {localMode && (
            <div className="mb-5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--foreground-muted)]">
              Mode Lokal: akun baru tersimpan lokal dengan 17 kategori standar dan dapat langsung kamu setujui dari halaman verifikasi.
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label htmlFor="fullName" className="mb-1.5 block text-sm font-medium">
                Nama Lengkap
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-[var(--foreground-subtle)]" />
                <input
                  id="fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama panggilan atau lengkap"
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pr-3.5 pl-10 text-sm placeholder:text-[var(--foreground-subtle)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-[var(--foreground-subtle)]" />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pr-3.5 pl-10 text-sm placeholder:text-[var(--foreground-subtle)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-[var(--foreground-subtle)]" />
                <input
                  id="password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pr-3.5 pl-10 text-sm placeholder:text-[var(--foreground-subtle)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              {loading ? "Mendaftarkan..." : "Daftar Sekarang"}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-[var(--foreground-muted)]">
            Sudah punya akun?{" "}
            <Link href="/auth/login" className="font-semibold text-[var(--primary)] hover:underline">
              Masuk di sini
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
