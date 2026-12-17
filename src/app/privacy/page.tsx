import Link from "next/link";
import { BrandLogo } from "@/components/ui/BrandLogo";

export default function PrivacyPolicyPage() {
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
            <h1 className="font-display text-2xl font-bold">Kebijakan Privasi</h1>
            <p className="mt-1 text-xs text-[var(--foreground-subtle)]">
              Pembaruan terakhir: 17 Desember 2026
            </p>
          </header>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--foreground-muted)]">
            <h2 className="font-display text-base font-semibold text-[var(--foreground)]">
              1. Data yang Kami Kumpulkan
            </h2>
            <p>
              MyFlow hanya mengumpulkan data yang kamu berikan secara langsung saat mendaftar dan menggunakan aplikasi, yaitu alamat email, nama lengkap (dari profil Google atau formulir pendaftaran), catatan transaksi keuangan, rekening, anggaran, target tabungan, serta foto struk yang kamu unggah.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--foreground-muted)]">
            <h2 className="font-display text-base font-semibold text-[var(--foreground)]">
              2. Penggunaan & Keamanan Data
            </h2>
            <p>
              Seluruh data disimpan secara privat di infrastruktur Supabase dengan isolasi akses per pengguna (Row Level Security). Data hanya digunakan untuk menampilkan pencatatan dan laporan keuangan pribadimu, serta tidak pernah dijual, disewakan, atau dibagikan kepada pihak ketiga untuk keperluan iklan.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--foreground-muted)]">
            <h2 className="font-display text-base font-semibold text-[var(--foreground)]">
              3. Penghapusan Data
            </h2>
            <p>
              Kamu dapat menghapus transaksi, foto struk, rekening, maupun mengajukan penghapusan akun kapan saja melalui pemilik aplikasi.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
