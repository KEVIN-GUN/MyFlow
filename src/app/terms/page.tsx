import Link from "next/link";
import { BrandLogo } from "@/components/ui/BrandLogo";

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[var(--surface)] px-4 py-12 text-[var(--foreground)]">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/auth/login" className="flex items-center gap-2.5">
            <BrandLogo size={36} />
            <span className="font-display text-lg font-bold tracking-tight">MyFlow</span>
          </Link>
          <Link
            href="/auth/login"
            className="text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            Kembali ke Halaman Masuk
          </Link>
        </div>

        <article className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 sm:p-8">
          <header className="border-b border-[var(--border)] pb-4">
            <h1 className="font-display text-2xl font-bold">Ketentuan Layanan</h1>
            <p className="mt-1 text-xs text-[var(--foreground-subtle)]">
              Pembaruan terakhir: 17 Desember 2026
            </p>
          </header>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--foreground-muted)]">
            <h2 className="font-display text-base font-semibold text-[var(--foreground)]">
              1. Akses Privat & Persetujuan Admin
            </h2>
            <p>
              MyFlow adalah aplikasi pencatatan keuangan pribadi dengan akses terbatas. Setiap akun baru memerlukan persetujuan manual dari administrator sebelum dapat mengakses fitur aplikasi.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--foreground-muted)]">
            <h2 className="font-display text-base font-semibold text-[var(--foreground)]">
              2. Penggunaan yang Wajar
            </h2>
            <p>
              Kamu bertanggung jawab atas keakuratan data transaksi yang dicatat serta menjaga kerahasiaan kredensial akunmu. Aplikasi ini disediakan sebagaimana adanya sebagai alat bantu pencatatan keuangan pribadi, bukan nasihat keuangan profesional.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
