"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  clearBrowserDemoCookies,
  DEMO_USER_EMAIL,
  isLocalMode,
} from "@/lib/local/config";
import { signInLocalDemoAccount } from "@/lib/local/browser-client";
import { BrandLogo } from "@/components/ui/BrandLogo";

export default function LoginPage() {
  const router = useRouter();
  const localMode = isLocalMode();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      clearBrowserDemoCookies();
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      if (data.user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("is_approved")
          .eq("id", data.user.id)
          .maybeSingle();

        if (profile?.is_approved) {
          router.push("/dashboard");
        } else {
          router.push("/auth/pending");
        }
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin() {
    setLoading(true);
    try {
      const { user, error } = await signInLocalDemoAccount();
      if (error || !user) {
        toast.error(error?.message || "Gagal masuk ke akun demo.");
        return;
      }
      toast.success("Masuk menggunakan Akun Demo MyFlow.");
      router.push("/dashboard");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setLoading(true);
    try {
      clearBrowserDemoCookies();
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        toast.error(error.message);
        setLoading(false);
      }
    } catch {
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
              Catatan keuangan pribadi terstruktur
            </p>
          </div>
        </div>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-xs sm:p-8">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold">Masuk</h2>
            <p className="mt-1 text-sm text-[var(--foreground-muted)]">
              Akses privat. Akun baru memerlukan persetujuan admin terlebih dahulu.
            </p>
          </div>

          <div className="mb-5 space-y-3 rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] p-4">
            <div>
              <p className="text-xs font-semibold text-[var(--primary)]">
                {localMode ? "Mode Lokal Aktif" : "Ingin Lihat Dulu Tanpa Login?"}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--foreground-muted)]">
                {localMode ? (
                  <>
                    Data disimpan langsung di perangkat ini dengan contoh transaksi 4 bulan terakhir (
                    <span className="font-medium text-[var(--foreground)]">{DEMO_USER_EMAIL}</span>).
                  </>
                ) : (
                  "Coba seluruh fitur MyFlow dengan data contoh 4 bulan terakhir tanpa perlu daftar akun."
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-foreground)] transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {localMode ? "Masuk Akun Demo Lokal" : "Lihat Akun Demo"}
            </button>
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-4 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] disabled:opacity-50"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            Lanjutkan dengan Google
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border)]" />
            <span className="text-xs text-[var(--foreground-subtle)]">atau masuk dengan email</span>
            <div className="h-px flex-1 bg-[var(--border)]" />
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-4">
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
                  placeholder={localMode ? DEMO_USER_EMAIL : "nama@email.com"}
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
              {loading ? "Memproses..." : "Masuk"}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-[var(--foreground-muted)]">
            Belum punya akun?{" "}
            <Link href="/auth/register" className="font-semibold text-[var(--primary)] hover:underline">
              Daftar akun baru
            </Link>
          </p>

          <div className="mt-4 flex items-center justify-center gap-4 text-xs text-[var(--foreground-subtle)]">
            <Link href="/privacy" className="hover:text-[var(--foreground)] hover:underline">
              Kebijakan Privasi
            </Link>
            <Link href="/terms" className="hover:text-[var(--foreground)] hover:underline">
              Ketentuan Layanan
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
