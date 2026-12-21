# MyFlow — Catatan Keuangan Pribadi

**MyFlow** adalah aplikasi web **Personal Finance & Budgeting (PWA)** modern berbahasa Indonesia yang dirancang dengan estetika *Modern Editorial Fintech* — cepat untuk mencatat transaksi harian, padat untuk menganalisis arus kas, dan nyaman dipakai di **PC (Desktop)** maupun **HP (Mobile)**.

**Live App & Akun Demo:** https://myflow-financial.vercel.app/
*(Klik tombol **Lihat Akun Demo** di halaman masuk untuk mencoba seluruh fitur dengan data contoh 4 bulan terakhir tanpa perlu membuat akun.)*

---

## Fitur Utama

### 1. Pencatatan Transaksi Cepat & Input Suara Bahasa Indonesia
- **3 Tipe Transaksi Inti:** Pengeluaran, Pemasukan, dan Transfer antar rekening.
- **Isi Dengan Suara (Hybrid):** Rekam ucapan alami Bahasa Indonesia via **Web Speech API (`id-ID`)** (contoh: *"beli kopi kenangan 45rb pakai gopay"* atau *"transfer dua ratus lima puluh ribu dari bca ke gopay kemarin"*) dengan parser lokal gratis — plus dukungan opsional **Gemini Flash** jika `GEMINI_API_KEY` diisi. Tersedia juga opsi **Ketik Kalimat Cepat** untuk browser tanpa mikrofon.
- **Fast-Entry UX:** Tombol nominal cepat (`+20rb`, `+50rb`, `+100rb`), duplikat transaksi sebelumnya, *Category Picker* (17 kategori Bahasa Indonesia + buat kategori kustom *inline*), serta opsi **Simpan & Catat Lagi**.
- **Lampiran Foto Struk:** Unggah, pratinjau (*lightbox*), dan hapus foto struk transaksi (tersimpan privat per pengguna di Supabase Storage).
- **Soft Delete & Tempat Sampah (30 Hari):** Konfirmasi hapus aman via `AlertDialog`, toast **Urungkan (Undo)** instan, serta halaman pemulihan transaksi (`/transactions/recover`).

### 2. Impor Mutasi Bank (PDF, Excel & CSV)
- Unggah file mutasi rekening **`.xlsx`**, **`.xls`**, **`.csv`**, atau **`.pdf`**.
- Parsing otomatis tanggal, nominal debet/kredit, deskripsi, dan deteksi potensi duplikat dengan tabel pratinjau interaktif sebelum dikonfirmasi masuk ke buku kas.

### 3. Rekening, Anggaran Siklus Gajian & Target Tabungan
- **Multi-Rekening:** 6 jenis rekening (`Tunai`, `Rekening bank`, `E-wallet`, `Kartu kredit`, `Tabungan`, `Investasi`), penyesuaian saldo otomatis tanpa menghapus riwayat lama, serta arsip rekening yang dikecualikan dari Total Saldo Bersih secara default (dapat di-toggle).
- **Anggaran Bulanan & 14 Hari:** Mendukung pengaturan **Tanggal Gajian (1–31)**, perhitungan proporsional (prorata) untuk anggaran 14 hari pada ringkasan bulanan, serta status `Normal`, `Mendekati Batas`, dan `Melebihi Batas`.
- **Target Tabungan:** Lacak progres target finansial dan riwayat kontribusi tanpa memotong saldo rekening terkait.
- **Transaksi Berulang Otomatis:** Engine idempoten untuk jadwal harian, mingguan, bulanan, dan tahunan, lengkap dengan kontrol jeda/aktifkan dan pencatatan manual instan.

### 4. Laporan Keuangan Interaktif & Ekspor Excel Profesional (`.xlsx`)
- **Halaman Laporan (`/reports`):** Filter periode (`Periode Ini`, `3 Bulan`, `6 Bulan`, `1 Tahun`, `Kustom`) & filter rekening, 4 kartu KPI (*Total Pemasukan*, *Total Pengeluaran*, *Arus Kas Bersih*, *Rasio Tabungan*), grafik tren mingguan/bulanan (Recharts), donut chart kategori interaktif dengan **klik *drilldown* daftar transaksi**, Anggaran vs Realisasi, dan 5 Pengeluaran Terbesar.
- **Ekspor Excel Ber-Styling + Grafik Native:** Menghasilkan workbook `.xlsx` 2 sheet (`Ringkasan & Grafik` dan `Transaksi`) dengan header emerald, kartu KPI, format mata uang `Rp #,##0`, AutoFilter, Freeze Panes, formula live (`=SUM`, `=SUMIF`, `=IF`), serta **2 grafik vektor native Excel** (*Clustered Column Chart* & *Doughnut Chart*) yang langsung tampil dan dapat diedit di Microsoft Excel, Google Sheets, maupun LibreOffice Calc.

### 5. Desain Dual-Mode & Keamanan Akses
- **Dual-Mode Responsive & PWA:** *Collapsible Left Sidebar* di Desktop (`>= lg`) dan *Fixed Bottom Navigation + Center FAB* di Mobile (`< lg`).
- **Signature Micro-Interactions:** Animasi angka bergulir (*Rolling Number* dengan `tabular-nums`), toggle privasi sembunyikan saldo, dan transisi tema **Terang ↔ Gelap** radial berbasis *View Transitions API* dengan dukungan `prefers-reduced-motion`.
- **Autentikasi & Persetujuan Admin:** Login via **Google OAuth** dan **Email/Password** (Supabase Auth) dengan gerbang persetujuan manual (`is_approved`) yang ditegakkan oleh Middleware & PostgreSQL Row Level Security (RLS), ditambah **Mode Demo Terisolasi** untuk pengunjung yang ingin mencoba dulu.

---

## Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| **Framework** | Next.js 15 (App Router, TypeScript, React 19, Server Components) |
| **Styling & UI** | Tailwind CSS v4, Radix UI (`Dialog`, `AlertDialog`, `Select`), Lucide Icons, Sonner |
| **Visualisasi Data** | Recharts (SVG responsive charts) |
| **Database, Auth & Storage** | Supabase (PostgreSQL + RLS, Auth Google & Email, Storage bucket `receipts`) |
| **Ekspor & Impor** | ExcelJS + OOXML Native Charts (`JSZip`), SheetJS (`xlsx`), `pdf-parse` |
| **Testing** | Vitest |
| **Deployment** | Vercel (Singapore `sin1` region) |

---

## Struktur Proyek

```text
├── public/                     # PWA manifest & ikon SVG MyFlow
├── supabase/migrations/        # Skema PostgreSQL, trigger kategori & RLS policies
└── src/
    ├── app/
    │   ├── (app)/              # Halaman terproteksi (dashboard, transactions, budget, goals, reports, accounts, recurring, settings)
    │   ├── api/                # Route handlers (export .xlsx, import parse, voice parse, local/demo sandbox)
    │   ├── auth/               # Login, register, pending approval, OAuth callback
    │   ├── privacy/ & terms/   # Halaman publik Kebijakan Privasi & Ketentuan Layanan
    ├── components/             # AppShell dual-mode, RollingNumber, SelectField, ThemeProvider, VoiceInputBar, charts
    ├── lib/
    │   ├── export/             # Generator ExcelJS + OOXML native charts
    │   ├── finance/            # Siklus tanggal gajian & perhitungan prorata 14 hari
    │   ├── import/             # Parser mutasi bank Excel/CSV/PDF
    │   ├── local/              # Engine penyimpanan lokal & sandbox Mode Demo
    │   ├── recurring/          # Engine auto-generate transaksi berulang
    │   ├── supabase/           # Client, server, middleware & memoized queries
    │   └── voice/              # Parser kalimat transaksi Bahasa Indonesia
    ├── styles/tokens.css       # Design tokens Light & Dark Mode
    └── types/database.ts       # Definisi tipe domain
```

---

## Menjalankan Secara Lokal

### 1. Instalasi Dependensi
```bash
git clone https://github.com/KEVIN-GUN/MyFlow.git
cd MyFlow
npm install
```

### 2. Konfigurasi Environment (`.env.local`)
Salin `.env.example` menjadi `.env.local`:

```env
# Kredensial Supabase (untuk mode produksi / cloud)
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Opsional: set ke true untuk langsung berjalan 100% lokal tanpa Supabase
NEXT_PUBLIC_LOCAL_MODE=true

# Opsional: aktifkan parsing suara berbasis Gemini Flash (default: parser lokal gratis)
# GEMINI_API_KEY=your-gemini-api-key
```

> **Mode Lokal Otomatis:** Jika `NEXT_PUBLIC_LOCAL_MODE=true` atau variabel Supabase belum diisi, MyFlow otomatis menggunakan penyimpanan lokal di `.local-data/` dengan data contoh 4 bulan terakhir sehingga bisa langsung dijalankan dan diuji.

### 3. Setup Database Supabase (Untuk Mode Production)
1. Buat project di [Supabase](https://supabase.com/).
2. Jalankan seluruh isi file `supabase/migrations/001_initial_schema.sql` melalui **Supabase SQL Editor**.
3. Konfigurasikan **Site URL** dan **Redirect URLs** (`/auth/callback`) di **Authentication → URL Configuration** (serta provider Google jika ingin login Google).
4. Setelah akun pertama mendaftar, ubah `is_approved` menjadi `true` pada tabel `public.profiles` di **Supabase Table Editor**.

### 4. Jalankan Server Pengembangan
```bash
npm run dev
```
Buka `http://localhost:3000` di browser.

---

## Skrip Tersedia

| Perintah | Deskripsi |
| :--- | :--- |
| `npm run dev` | Menjalankan server pengembangan lokal |
| `npm run build` | Membangun production bundle Next.js |
| `npm run start` | Menjalankan hasil production build |
| `npm run test` | Menjalankan seluruh unit test (Vitest) |
| `npm run typecheck` | Memeriksa tipe TypeScript (`tsc --noEmit`) |
