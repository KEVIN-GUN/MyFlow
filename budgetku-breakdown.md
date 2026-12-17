# Breakdown & Analisis Website: Budgetku

> **URL Target:** https://budgetku-weld.vercel.app/
> **Tagline / Deskripsi:** *"Catatan keuangan pribadi untuk kebutuhan sehari-hari."*
> **Tanggal Analisis:** 16 Desember 2026
> **Metode:** Inspeksi langsung *end-to-end* pada kondisi kosong (*empty state*) maupun terisi (*populated state*) menggunakan akun dummy — mencakup uji coba multi-rekening, 5 tipe transaksi, pelunasan utang/piutang, anggaran bulanan & 14 hari (*normal* & *over-budget*), kontribusi target tabungan, grafik laporan, arsip rekening, hapus & pemulihan transaksi, serta struktur file ekspor Excel (`.xlsx`).

---

## 1. Ringkasan Eksekutif

**Budgetku** adalah aplikasi web **Personal Finance & Budgeting** berbasis **Progressive Web App (PWA)** berdesain *mobile-first* yang dibangun khusus untuk kebiasaan keuangan pengguna di Indonesia (mata uang Rupiah / `Rp`, antarmuka Bahasa Indonesia, siklus gajian lokal, serta integrasi ekosistem bank & e-wallet lokal).

Konsep utamanya adalah **buku kas digital modern dengan kecepatan catat tinggi (*fast entry*)** dan **logika akuntansi praktis** — memisahkan arus kas riil (*Pemasukan/Pengeluaran*) dari pergerakan saldo internal/pinjaman (*Transfer, Utang, Piutang, Pelunasan*), serta menjaga integritas data lewat mekanisme jurnal & *snapshot recovery*.

### Nilai Jual Utama (Key Differentiators)
1. **Siklus Anggaran Fleksibel (`Tanggal Gajian` 1–31 + Siklus 14 Hari):** Mendukung tanggal awal periode kustom sekaligus anggaran 2 mingguan yang otomatis dihitung secara **proporsional (prorata)** pada ringkasan bulanan.
2. **5 Tipe Transaksi + Modul Pelunasan Utang/Piutang (`/transactions/debts`):** Memisahkan pencatatan pinjaman dari pemasukan/pengeluaran, mendukung pelunasan dari rekening berbeda, dan otomatis membuat transaksi anak `Pelunasan utang` tertaut via UUID referensi.
3. **Impor Transaksi dari Gmail (Read-Only):** Deteksi transaksi dari email notifikasi **BCA, Shopee/ShopeePay, dan GoPay** tanpa menyimpan data sebelum dikonfirmasi pengguna.
4. **Pemulihan Transaksi Terhapus Berbasis Jurnal & Snapshot (`SHA-256`):** Memindai histori *journal event* & *backup snapshot*, memvalidasi kelayakan rekening sumber, membuat *safety snapshot*, lalu memulihkan transaksi secara selektif.
5. **Pengalaman Input Cepat (*Fast Entry UX*):** Tombol nominal instan (`+20rb`, `+50rb`, `+100rb`), modal **Duplikat transaksi sebelumnya**, *category picker* + buat kategori *inline*, serta tombol `Simpan & catat lagi`.
6. **PWA, Privasi, Pengingat & Ekspor Excel (`.xlsx`):** Mendukung *hide balance* (`••••••••`), mode Terang/Gelap/Sistem, pengingat harian ~20.00 WIB, serta ekspor penuh 11 kolom ke `.xlsx`.

---

## 2. Arsitektur Informasi & Peta Situs (Sitemap)

### 2.1 Struktur Shell Navigasi
Budgetku menerapkan **Mobile-First App Shell** yang identik pada tampilan mobile maupun desktop:
- **Top App Bar (di `/dashboard`):**
  - Kiri: Logo buku kas SVG (`Rp`) + teks **Budgetku** → `/dashboard`.
  - Kanan: Tombol ikon roda gigi (**Pengaturan**) → `/settings`.
- **Sticky Back Header (di halaman sekunder & form):**
  - Tombol `arrow_back` + judul halaman (`<h1>`) menempel di bagian atas.
- **Fixed Bottom Navigation Bar (5 slot + Center FAB):**
  1. **Beranda** (`/dashboard`)
  2. **Transaksi** (`/transactions`)
  3. **Catat** — *Floating Action Button* bulat gelap menonjol di tengah (`/transactions/new`)
  4. **Anggaran** (`/budget`)
  5. **Rekening** (`/accounts`)

### 2.2 Diagram Alur Navigasi Lengkap

```mermaid
flowchart TD
    Root["/ (Root Redirect)"] --> Login["/auth/login (Google OAuth)"]
    Login --> Dashboard["/dashboard (Beranda)"]

    subgraph BottomNav["Navigasi Utama (Fixed Bottom Bar)"]
        Dashboard
        Tx["/transactions (Transaksi)"]
        TxNew["/transactions/new (Catat Transaksi)"]
        Budget["/budget (Anggaran)"]
        Accounts["/accounts (Rekening)"]
    end

    Dashboard --> Settings["/settings (Pengaturan)"]
    Dashboard --> Budget
    Dashboard --> Accounts
    Dashboard --> TxNew

    Tx --> TxEdit["/transactions/:id/edit (Ubah Transaksi)"]
    Tx --> TxDebts["/transactions/debts (Utang & Piutang)"]
    Tx --> TxRecover["/transactions/recover (Pulihkan Transaksi)"]
    Tx --> Gmail["/settings/gmail (Impor Gmail)"]

    Budget --> BudgetNew["/budget/items/new (Tambah Anggaran)"]
    Budget --> BudgetItemEdit["/budget/items/:id/edit (Ubah Bulanan)"]
    Budget --> BudgetCycleEdit["/budget/cycles/:id/edit (Ubah 14 Hari)"]
    Budget --> Goals["/goals (Target Tabungan)"]

    Goals --> GoalsNew["/goals/new (Tambah Target)"]
    Goals --> GoalDetail["/goals/:id (Detail Target)"]
    GoalDetail --> GoalContrib["/goals/:id/contribute (Tambah Kontribusi)"]
    GoalDetail --> GoalEdit["/goals/:id/edit (Ubah Target)"]

    Accounts --> AccountsNew["/accounts/new (Tambah Rekening)"]
    Accounts --> AccountsEdit["/accounts/:id/edit (Ubah Rekening)"]
    Accounts --> TxFiltered["/transactions?account=:id"]

    Settings --> Reports["/reports (Laporan)"]
    Settings --> Recurring["/recurring (Transaksi Berulang)"]
    Recurring --> RecurringEdit["/recurring/:id/edit (Ubah Jadwal)"]
    Settings --> Gmail
    Settings --> IncomeDate["/settings/income-date (Tanggal Gajian)"]
    Settings --> ExportAPI["GET /api/export/transactions (.xlsx)"]
```

### 2.3 Inventaris Lengkap Route (25 Halaman) & API Endpoints (4 Endpoint)

| Route / Endpoint | Judul / Peran | Akses Dari | Fungsi Utama |
| :--- | :--- | :--- | :--- |
| `/` | *(Redirect)* | URL awal | Mengarahkan ke `/auth/login` atau `/dashboard` |
| `/auth/login` | Masuk | Auth guard | Login / daftar eksklusif Google OAuth |
| `/dashboard` | Beranda | Bottom Nav #1 | Saldo bersih, pemasukan/pengeluaran, progres anggaran, rekening aktif, transaksi terbaru |
| `/transactions` | Transaksi | Bottom Nav #2 | Riwayat transaksi terkelompok per hari, filter lengkap, akses utang/piutang & recovery |
| `/transactions?account=<uuid>` | Transaksi Rekening | `/accounts` / `/budget` | Riwayat transaksi terfilter untuk satu rekening spesifik |
| `/transactions/new` | Tambah transaksi | Center FAB (`+`) | Pencatatan 5 jenis transaksi + duplikat + opsi berulang |
| `/transactions/<uuid>/edit` | Ubah transaksi | Menu `more_vert` | Edit transaksi Pengeluaran, Pemasukan, atau Transfer |
| `/transactions/debts` | Utang & piutang | `/transactions` | Ringkasan total utang/piutang & alur pelunasan penuh |
| `/transactions/recover` | Pulihkan transaksi | `/transactions` | Scan & pulihkan transaksi terhapus berbasis snapshot & jurnal |
| `/budget` | Anggaran | Bottom Nav #4 | Ringkasan anggaran prorata, kartu batas kategori (normal & over-budget) |
| `/budget/items/new?month=YYYY-MM` | Tambah anggaran | `/budget` | Tambah batas kategori bulanan atau siklus 14 hari |
| `/budget/items/<uuid>/edit` | Ubah anggaran (Bulanan) | Menu `more_vert` | Edit batas & catatan anggaran bulanan |
| `/budget/cycles/<uuid>/edit` | Ubah anggaran (14 hari) | Menu `more_vert` | Edit batas & tanggal mulai siklus 14 hari berikutnya |
| `/goals` | Target Tabungan | `/budget` | Akumulasi target aktif, tab `Aktif`/`Tercapai`/`Arsip`, tombol `Nabung` |
| `/goals/new` | Tambah target | `/goals` | Form pembuatan target tabungan baru |
| `/goals/<uuid>` | Detail Target | Kartu target | Progres detail, sisa waktu, riwayat & hapus kontribusi, arsip/hapus target |
| `/goals/<uuid>/contribute` | Tambah Kontribusi | `/goals` & detail | Menambah catatan nominal tabungan pada target |
| `/goals/<uuid>/edit` | Ubah Target | Detail target | Edit informasi target termasuk dropdown `Status` (`Aktif`/`Tercapai`/`Arsip`) |
| `/accounts` | Rekening | Bottom Nav #5 | Total saldo akun, grup rekening berdasarkan tipe, bagian `Arsip` (collapsible) |
| `/accounts/new` | Tambah rekening | `/accounts` | Tambah dompet/rekening baru dengan `Saldo awal` |
| `/accounts/<uuid>/edit` | Ubah rekening | Menu `more_vert` | Edit nama, jenis, dan `Saldo saat ini` (otomatis catat `Penyesuaian Saldo`) |
| `/reports` | Laporan | `/settings` | Selisih arus kas & 3 analitik visual berbasis Recharts + progress bar |
| `/recurring` | Transaksi Berulang | `/settings` | Estimasi beban rutin bulanan, tab `Aktif`/`Dijeda`, tombol `+ Catat sekarang` |
| `/recurring/<uuid>/edit` | Ubah transaksi berulang | `/recurring` | Edit frekuensi, interval (`Setiap`), tanggal mulai/berakhir, status aktif |
| `/settings` | Pengaturan | Ikon gear | Profil Google, hub fitur sekunder, Tema, Pengingat, Gajian, Ekspor, Keluar |
| `/settings/gmail` | Impor dari Gmail | `/settings`, `/transactions` | OAuth read-only email mutasi BCA, Shopee, GoPay |
| `/settings/income-date` | Tanggal Gajian | `/settings` | Pengaturan tanggal awal siklus bulanan (`1`–`31`) |
| `POST /api/transactions/recovery/search` | *(API)* | `/transactions/recover` | Mencari kandidat transaksi terhapus & memeriksa kelayakan rekening sumber |
| `POST /api/transactions/recovery/apply` | *(API)* | `/transactions/recover` | Membuat `safetySnapshot` dan memulihkan transaksi terpilih |
| `GET /api/export/transactions` | *(API)* | `/settings` | Mengunduh file `budgetku-transaksi-YYYY-MM-DD.xlsx` |
| `GET /api/gmail/connect` | *(API)* | `/settings/gmail` | Memulai alur otorisasi Gmail OAuth |

---

## 3. Breakdown Fitur Halaman per Halaman (Empty & Populated State)

### 3.1 Autentikasi (`/auth/login`)
- Seluruh route aplikasi bersifat *auth-gated*; pengunjung anonim langsung diarahkan ke `/auth/login`.
- Hanya menyediakan tombol **`Lanjutkan dengan Google`** di dalam kartu putih terpusat (`max-w-sm`, mode terang terkunci), tanpa *landing page*, mode demo/guest, form email/password, maupun tautan kebijakan privasi.

### 3.2 Beranda (`/dashboard`)
Grid responsif (1 kolom di mobile/tablet, 2 kolom di layar `xl`) berisi 4 blok utama:
1. **Hero Card — `Total Saldo Bersih`:**
   - Status hijau `Aktif` + tombol ikon mata (`Sembunyikan saldo`) yang menyamarkan angka menjadi `••••••••` tanpa mengubah data.
   - Angka besar berformat `Rp` (`tabular-nums`) + rentang periode berjalan (misal `Periode 1 Des 2026 – 31 Des 2026`).
   - Sub-kartu berdampingan: **`Pemasukan`** (`+Rp ...`, hijau) dan **`Pengeluaran`** (`- Rp ...`, merah).
2. **Kartu Ringkasan Anggaran (`Anggaran <Periode>`):**
   - Tautan `Detail` → `/budget`.
   - Menampilkan `Terpakai Rp X dari Rp Y` (termasuk angka prorata untuk anggaran 14 hari), *progress bar* horizontal hijau/merah, persentase terpakai (`61% terpakai`), dan `Sisa Rp Z`.
3. **Kartu `Rekening & Dompet`:**
   - Tautan `Lihat Semua` → `/accounts`.
   - Deretan kartu ringkas per rekening **aktif** (ikon jenis rekening, label huruf kapital seperti `TABUNGAN` / `E-WALLET`, nama rekening, saldo aktual). Rekening yang diarsipkan tidak tampil di sini.
4. **Kartu `Transaksi Terbaru`:**
   - Menampilkan daftar transaksi terbaru dengan ikon arah arus kas & nominal berwarna, atau *empty state* + CTA `+ Tambah transaksi`.

### 3.3 Riwayat Transaksi (`/transactions`, `/transactions/<id>/edit` & `/transactions/debts`)
- **Kontrol Atas:** Judul `Transaksi`, tombol `Pulihkan transaksi terhapus`, banner `Impor dari Gmail`, serta tombol lebar penuh **`Utang & piutang`** → `/transactions/debts`.
- **Filter & Pencarian:**
  - Chip rekening aktif (bila datang dari `/transactions?account=<uuid>`), tab tipe (`Semua`, `Pemasukan`, `Pengeluaran`, `Transfer`, `Utang`, `Piutang`), dropdown bulan (`Semua bulan`), drawer `Filter` (Rekening & Kategori + `Atur ulang filter`), dan kolom `Cari transaksi`.
  - Kartu ringkasan periode menampilkan keterangan eksplisit bahwa total periode tidak berubah mengikuti filter lokal.
- **Pengelompokan & Anatomi Baris Transaksi (Dikelompokkan per Hari, misal `Hari Ini · 16 Desember 2026`):**
  - **Pengeluaran:** Lingkaran merah `arrow_upward`, Merchant/Nama, `Kategori · Rekening`, `-Rp ...` merah, menu `more_vert` (`Edit`, `Hapus`).
  - **Pemasukan:** Lingkaran hijau `arrow_downward`, Merchant/Nama, `Kategori · Rekening`, `+Rp ...` hijau, menu `more_vert` (`Edit`, `Hapus`).
  - **Transfer:** Ikon netral `swap_horiz`, Catatan/Label, `Rekening Asal → Rekening Tujuan`, nominal tanpa tanda `Rp ...`, menu `more_vert`.
  - **Utang:** Lingkaran hijau `arrow_downward`, Nama pihak, `Utang · Rekening`, `+Rp ...` hijau *(tanpa menu `more_vert`)*.
  - **Piutang:** Lingkaran merah `arrow_upward`, Nama pihak, `Piutang · Rekening`, `-Rp ...` merah *(tanpa menu `more_vert`)*.
  - **Pelunasan utang:** Lingkaran merah `arrow_upward`, Nama pihak, `Pelunasan utang · Rekening`, `-Rp ...` merah *(tanpa menu `more_vert`)*.
- **Ubah Transaksi (`/transactions/<uuid>/edit`):**
  - Segmented toggle `Pengeluaran | Pemasukan | Transfer`, pemilih tanggal, Nominal + quick pills, chip Rekening, Kategori, Toko, Catatan, dan `Simpan perubahan`. Penghapusan hanya dilakukan dari menu `more_vert` di daftar `/transactions` (memicu dialog `window.confirm()` bawaan browser).
- **Halaman Utang & Piutang (`/transactions/debts`):**
  - Ringkasan `Total utang` (merah) & `Total piutang` (hijau).
  - Kartu per catatan menampilkan status (`Belum lunas` / `Lunas`), nama pihak, nominal, dan tanggal jatuh tempo.
  - Tombol status **`Belum`** / **`Sudah`**. Menekan **`Sudah`** membuka form pelunasan *inline*:
    - `Tanggal pelunasan aktual` (wajib diisi sebelum tombol aktif)
    - `Rekening aktual` (bisa memilih rekening mana pun yang aktif)
    - Pratinjau saldo dinamis (`Saldo akan berkurang Rp X.` / `Saldo akan bertambah Rp X.`)
    - Tombol **`Konfirmasi pelunasan`** (saat ini hanya mendukung **pelunasan penuh / 100%**, belum mendukung cicilan/parsial).

### 3.4 Form Catat Transaksi (`/transactions/new`)
- **5 Tab Tipe:** `Pengeluaran`, `Pemasukan`, `Transfer`, `Utang`, `Piutang`.
- **Input Cepat:** Stepper tanggal `< Tanggal transaksi >`, input nominal besar `Rp` + tombol cepat `+20rb`, `+50rb`, `+100rb`, `Reset`.
- **Modal `Duplikat transaksi sebelumnya`:** Dialog pencarian transaksi lama (menampilkan merchant/tipe, rekening, tanggal `YYYY-MM-DD`, catatan, nominal bertanda). Mengklik item langsung menyalin isian ke form tanpa otomatis menyimpan.
- **Category Picker (Dialog) & 17 Kategori Bawaan:**
  - Dilengkapi pencarian + opsi inline **`Buat kategori baru`** (`Nama kategori` → `Simpan dan pilih kategori`).
  - *Pengeluaran (11):* `Food & Beverage`, `Transportation`, `Shopping`, `Bills & Utilities`, `Entertainment`, `Health & Sports`, `Education`, `Donations & Gifts`, `Travel`, `Other Financial Expenses`, `Other Expense`.
  - *Pemasukan (6):* `Salary`, `Freelance`, `Bonus`, `Investment Income`, `Gift Received`, `Other Income`.
- **Opsi Berulang (`Jadikan transaksi berulang`):** Membuka `Frekuensi` (`Setiap hari`, `Setiap minggu`, `Setiap bulan`, `Setiap tahun`) dan toggle `Sampai waktu yang tidak ditentukan`.
- **Dual CTA:** `Simpan & catat lagi` (menampilkan toast `Transaksi berhasil dicatat.` lalu mereset form di halaman yang sama) dan `Simpan & selesai`.

### 3.5 Pemulihan Transaksi (`/transactions/recover`)
- Otomatis memanggil `POST /api/transactions/recovery/search` saat halaman dibuka.
- Jika ditemukan kandidat layak (*eligible*), tampil banner `X transaksi dapat dipulihkan`, kolom pencarian (*berdasarkan keterangan atau tanggal*), daftar checkbox per transaksi (nama, nominal, waktu catat `WIB`), dan tombol **`Pulihkan X transaksi`**.
- Menekan pulihkan memanggil `POST /api/transactions/recovery/apply` yang terlebih dahulu membuat **`safetySnapshot`** sebelum mengembalikan transaksi ke buku kas dan memunculkan toast `X transaksi berhasil dipulihkan.`

### 3.6 Anggaran (`/budget`, `/budget/items/*` & `/budget/cycles/*`)
- **Header & Navigasi:** Stepper bulan (`< Desember 2026 >`) + tautan `Target Tabungan →` (`/goals`).
- **Kartu Ringkasan Bulanan:** `TOTAL ANGGARAN BULANAN`, `SISA TERSEDIA`, *progress bar*, persentase terpakai, hitung mundur hari (`Tersisa X hari pada periode ini`), serta catatan penjelasan prorata jika ada anggaran 14 hari.
- **Perbedaan Kartu Normal vs Over-Budget:**
  - **Normal (contoh 45%):** Progress bar **hijau**, sisa positif (`Sisa Rp 55.000`), badge hijau `check_circle Normal`.
  - **Over-Budget (contoh 175%):** Progress bar penuh berwarna **merah**, sisa negatif (`Sisa -Rp 15.000`), badge merah `error Melebihi batas`.
- **Dua Tipe Anggaran (Entitas & Route Edit Terpisah):**
  - **Bulanan (`/budget/items/<uuid>/edit`):** Berlaku mengikuti periode bulanan/tanggal gajian.
  - **Setiap 14 Hari (`/budget/cycles/<uuid>/edit`):** Meminta `Tanggal mulai` dan otomatis menghitung `Tanggal akhir` (+13 hari / 14 hari inklusif, misal `10 Des – 23 Des`). Pengeditan batas atau tanggal mulai berlaku pada siklus berikutnya.
- Setiap kartu juga menyediakan tautan cepat `Lihat riwayat transaksi` dan menu `more_vert` (`Edit`, `Hapus`).

### 3.7 Target Tabungan (`/goals`, `/goals/<id>`, `/goals/<id>/contribute` & `/edit`)
- **Ringkasan Atas (`/goals`):** Kartu `AKUMULASI TARGET AKTIF`, badge persentase (`25% Tercapai`), total terkumpul vs total target, progress bar, dan tab filter `Aktif` / `Tercapai` / `Arsip`.
- **Kartu Target:** Ikon pilihan (`Celengan`, `Target`, `Liburan`, `Pendidikan`, `Rumah`, `Hadiah`), nama target, label rekening penanda, persentase, progress bar, `Sisa Rp ... lagi`, `Batas waktu`, dan tombol cepat **`Nabung`**.
- **Halaman Detail (`/goals/<uuid>`):**
  - Badge status (`Target Aktif`), menu `more_vert` (`Edit Target`, `Arsipkan Target`, `Hapus Target`), ringkasan `Terkumpul Saat Ini`, `Sisa Target`, `Target Waktu` (termasuk hitung mundur seperti `6 bulan lagi`), dan `Akun Simpanan`.
  - Tombol `Tambah Kontribusi` (`/goals/<uuid>/contribute`: `Nominal`, `Tanggal`, `Catatan`) & `Ubah Target` (`/goals/<uuid>/edit`: menambahkan dropdown `Status` = `Aktif` / `Tercapai` / `Arsip`).
  - Bagian **`Riwayat Kontribusi`** dengan tombol hapus *inline* pada setiap setoran.

### 3.8 Rekening & Dompet (`/accounts`, `/accounts/new` & `/accounts/<id>/edit`)
- **Ringkasan & Pengelompokan:** `TOTAL SALDO AKUN`, jumlah `Akun Aktif`, dan pengelompokan otomatis ke dalam 6 kategori (`Tunai`, `Rekening bank`, `E-wallet`, `Kartu kredit`, `Tabungan`, `Investasi`) lengkap dengan subtotal per grup.
- **Edit Rekening (`/accounts/<uuid>/edit`):** Field `Saldo awal` berubah menjadi **`Saldo saat ini`**. Jika nominal diubah, aplikasi **tidak menghapus transaksi lama**, melainkan otomatis mencatat transaksi **`Penyesuaian Saldo`** di riwayat transaksi.
- **Arsip Rekening (`Arsipkan` / `Pulihkan`):**
  - Rekening yang diarsipkan berpindah ke bagian *collapsible* **`Arsip (N)`** di bawah halaman `/accounts` dan disembunyikan dari kartu `Rekening & Dompet` di `/dashboard`.
  - Di dalam bagian Arsip, menu `more_vert` berubah menjadi `Edit`, **`Pulihkan`** (mengaktifkan kembali rekening), dan `Hapus`.

### 3.9 Laporan (`/reports`) & Transaksi Berulang (`/recurring`)
- **Laporan (`/reports`):**
  - Stepper periode + Kartu Ringkasan (`Selisih`, `Pemasukan`, `Pengeluaran`).
  - **Grafik 1 — `Pengeluaran per kategori`:** **Horizontal Bar Chart (Recharts SVG)** berwarna navy (`hsl(var(--primary))`) disertai daftar rincian persentase & nominal per kategori.
  - **Grafik 2 — `Tren pemasukan vs pengeluaran` (`6 periode terakhir`):** **Grouped Vertical Bar Chart (Recharts SVG)** 6 bulan (batang hijau vs merah, grid horizontal putus-putus, sumbu Y ringkas seperti `Rp6.0 jt`) + callout periode berjalan.
  - **Grafik 3 — `Anggaran vs realisasi`:** Daftar progress bar komparatif; kategori 14 hari dilabeli `14 hari (proporsional)` dan status berlebih ditandai merah (`Lebih Rp ...`).
- **Transaksi Berulang (`/recurring` & `/recurring/<uuid>/edit`):**
  - Kartu ringkasan **`TOTAL BEBAN RUTIN BULANAN`** (estimasi total pengeluaran rutin aktif) + tab `Aktif` / `Dijeda`.
  - Kartu jadwal menampilkan nama, badge `Aktif`, kategori & rekening, nominal, frekuensi, tanggal jatuh tempo berikutnya, switch `Aktif`, tombol **`+ Catat sekarang`**, `Edit`, dan `Hapus`.
  - **Sifat Pengingat (*Semi-Automatic*):** Catatan kaki menegaskan bahwa daftar ini adalah jadwal pengingat dan pencatatan ke buku kas dilakukan pengguna melalui tombol `Catat sekarang`.
  - Halaman Edit menyediakan kontrol lanjutan: `Nama`, `Jenis transaksi`, `Nominal`, `Dari rekening`, `Kategori`, `Frekuensi`, interval **`Setiap`** (misal tiap `1` bulan), `Mulai`, `Berakhir`, `Jatuh tempo berikutnya`, checkbox `Buat otomatis`, `Aktif`, `Toko`, `Catatan`.

### 3.10 Pengaturan (`/settings`, `/settings/gmail` & `/settings/income-date`)
- **Profil Google & Keluar**, akses ke `Laporan`, `Transaksi berulang`, `Impor dari Gmail`, pemilih **Tema** (`Terang`, `Gelap`, `Sistem`), **Pengingat harian** (~20.00 WIB via izin notifikasi browser), **Tanggal Gajian** (grid `1`–`31`), dan tombol **Ekspor transaksi (`.xlsx`)**.

---

## 4. Logika Bisnis & Aturan Akuntansi (Terverifikasi Langsung)

### 4.1 Matriks Perhitungan Saldo, KPI & Ringkasan Harian

| Jenis Transaksi | Saldo Rekening | Total Saldo Bersih | KPI `Pemasukan` / `Pengeluaran` | Net Harian (`/transactions`) |
| :--- | :--- | :--- | :--- | :--- |
| **Pengeluaran** | Rekening asal **`-`** | Berkurang (`-`) | Masuk **Pengeluaran** | Berkurang (`-`) |
| **Pemasukan** | Rekening tujuan **`+`** | Bertambah (`+`) | Masuk **Pemasukan** | Bertambah (`+`) |
| **Transfer** | Asal **`-`**, Tujuan **`+`** | **Tetap (`0`)** | **Dikecualikan** | **Tetap (`0`)** |
| **Utang** | Rekening **`+`** | Bertambah (`+`) | **Dikecualikan** | Bertambah (`+`) |
| **Piutang** | Rekening **`-`** | Berkurang (`-`) | **Dikecualikan** | Berkurang (`-`) |
| **Pelunasan utang** | Rekening aktual **`-`** | Berkurang (`-`) | **Dikecualikan** | Berkurang (`-`) |
| **Pengembalian piutang** | Rekening aktual **`+`** | Bertambah (`+`) | **Dikecualikan** | Bertambah (`+`) |
| **Penyesuaian Saldo** | Mengikuti selisih baru | Mengikuti selisih baru | — | Tercatat di riwayat |
| **Kontribusi Target Tabungan** | **Tidak berubah (`0`)** | **Tidak berubah (`0`)** | **Tidak berubah** | Tidak masuk daftar transaksi |

### 4.2 Aturan Edge Case Penting yang Ditemukan
1. **Rekening Arsip Tetap Dihitung dalam Total Saldo:** Mengarsipkan rekening hanya menyembunyikannya dari daftar aktif `/dashboard`, tetapi saldonya **tetap masuk** ke `Total Saldo Akun` dan `Total Saldo Bersih`.
2. **Rumus Prorata Anggaran 14 Hari:** Pada ringkasan bulanan (`/budget`, `/dashboard`, `/reports`), batas anggaran 14 hari dikonversi proporsional sesuai jumlah hari aktif dalam bulan tersebut:
   $$\text{Alokasi Proporsional} = \text{Batas 14 Hari} \times \frac{\text{Jumlah Hari Aktif dalam Periode}}{14}$$
   *(Contoh terverifikasi: batas Rp 20.000 dimulai 10 Des pada bulan 31 hari → 22 hari aktif → $20.000 \times 22 / 14 = \text{Rp } 31.428{,}57$.)*
3. **Aturan Siklus Tanggal Gajian (`1`–`31`):**
   - Periode pertama selalu mulai tanggal `1`; periode berikutnya mengikuti tanggal gajian terpilih.
   - Riwayat periode yang sudah selesai tidak berubah mundur.
   - Anggaran 14 hari tetap mengikuti siklus 14 harinya sendiri.
   - Pilihan tanggal `29`–`31` otomatis menyesuaikan hari terakhir pada bulan yang lebih pendek.
4. **Guard Ketergantungan Recovery:** Jika transaksi dihapus lalu rekening sumbernya sedang diarsipkan/tidak tersedia, endpoint `/api/transactions/recovery/search` menandai kandidat sebagai `eligible: false` (`"Rekening sumber sudah tidak tersedia."`) dan menyembunyikannya hingga rekening dipulihkan kembali.
5. **Imutabilitas Baris Utang/Piutang di `/transactions`:** Transaksi `Utang`, `Piutang`, dan `Pelunasan utang` sengaja tidak diberi tombol `Edit`/`Hapus` di daftar transaksi umum agar siklus hidupnya terkendali melalui `/transactions/debts`.

---

## 5. Sistem Desain & Analisis UI/UX

### 5.1 Filosofi Visual & Komponen
Menggabungkan primitif **shadcn/ui** (Radix-style accessible dialogs/menus, border tipis, fokus ring) dengan skala tipografi & token permukaan **Material Design 3** (`bg-surface-container-lowest`, `text-headline-lg`, `text-title-md`, `text-label-md`). Tampilannya bersih (*calm fintech*), fokus pada keterbacaan angka.

### 5.2 Token Warna (Light & Dark Mode)

| Peran Semantik | CSS Variable | Light Mode (HSL) | Dark Mode (HSL) | Penggunaan |
| :--- | :--- | :--- | :--- | :--- |
| Latar Utama | `--background` / `--surface` | `210 40% 98%` (`#F8FAFC`) | `222 47% 11%` (`#0F172A`) | Kanvas halaman |
| Permukaan Kartu | `--card` / `--surface-container-lowest` | `0 0% 100%` (`#FFFFFF`) | `222 47% 9%` / `217 33% 17%` | Kartu KPI, form, daftar |
| Sub-permukaan | `--surface-container-low` | `210 40% 96%` | `217 33% 17%` | Kotak Pemasukan/Pengeluaran |
| Garis Batas | `--border` | `214 32% 91%` | *(slate gelap)* | Border kartu & pembatas |
| Utama / Teks | `--primary` / `--foreground` | `222 47% 11%` (`#0F172A`) | `213 27% 84%` | Judul, saldo, FAB `+`, bar chart |
| Indikator Aktif | `--secondary` | `160 94% 30%` | — | Dot `Aktif`, progress bar normal |
| Pemasukan | `--income` | `160 94% 25%` (emerald) | `160 84% 52%` | Angka/ikon pemasukan & bar tren |
| Pengeluaran | `--expense` | `0 74% 42%` (crimson) | `0 91% 71%` | Angka/ikon pengeluaran, over-budget |

### 5.3 Tipografi, Ikonografi & Visualisasi
- **Font:** `Inter` (self-hosted Next.js font) + `tabular-nums` pada seluruh nominal Rupiah.
- **Ikon:** **Material Symbols Outlined** + logo SVG kustom (`/icons/budgetku-ledger.svg`).
- **Grafik:** **Recharts** (pure SVG responsive, tanpa `<canvas>`).
- **Responsivitas:** Mendukung `env(safe-area-inset-bottom)` & `pt-safe` untuk perangkat mobile, serta pelebaran grid kontainer hingga `xl:max-w-6xl` (`xl:grid-cols-2`).

---

## 6. Arsitektur Teknis, Format Ekspor & Model Data (ERD)

### 6.1 Stack Teknologi Terverifikasi
- **Fullstack Framework:** **Next.js (App Router)** — route group `app/(app)/*`, React Server Components (RSC streaming `?_rsc=...`), dan Next.js Server Actions.
- **Hosting & Telemetri:** **Vercel**, **Vercel Analytics**, dan **Vercel Speed Insights**.
- **UI & Charts:** **Tailwind CSS**, **shadcn/ui** + token Material 3, **Recharts** (SVG charts), `ThemeProvider`, `ToastProvider`.
- **PWA & Browser API:** `/manifest.webmanifest` (`display: standalone`, `start_url: /dashboard`), Web Push Notifications, dan native `window.confirm()` untuk konfirmasi hapus.
- **Arsitektur Data & Recovery:** Pola *server-only data access* (tanpa endpoint database langsung di browser), disertai *event journal* (`journalEventId`), *periodic snapshots* (`SHA-256`), dan `safetySnapshot` sebelum operasi pemulihan.

### 6.2 Spesifikasi File Ekspor Excel (`GET /api/export/transactions`)
- **Nama File:** `budgetku-transaksi-YYYY-MM-DD.xlsx`
- **MIME Type:** `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
- **Worksheet:** 1 sheet bernama **`Transaksi`**
- **Urutan 11 Kolom Persis:**

| # | Nama Kolom | Contoh / Format Data |
| :-: | :--- | :--- |
| 1 | `Tanggal` | Excel date serial number (tanggal transaksi) |
| 2 | `Jenis transaksi` | `Pengeluaran`, `Pemasukan`, `Transfer`, `Utang`, `Piutang`, `Pelunasan utang` |
| 3 | `Nominal (Rp)` | Numerik murni (tanpa simbol `Rp` atau tanda minus) |
| 4 | `Kategori` | Nama kategori (kosong untuk Transfer/Utang/Piutang/Pelunasan) |
| 5 | `Rekening` | Nama rekening sumber / utama |
| 6 | `Rekening tujuan` | Nama rekening tujuan (khusus `Transfer`) |
| 7 | `Catatan` | Teks catatan transaksi (otomatis `"Pelunasan"` saat melunasi utang) |
| 8 | `Merchant` | Nama toko / nama pihak counterparty (misal nama pemberi/penerima utang) |
| 9 | `Sumber` | `Manual`, `Gmail`, dsb. |
| 10 | `Jatuh tempo` | Excel date serial number (khusus `Utang` & `Piutang`) |
| 11 | `Referensi utang/piutang` | UUID bersama yang menautkan transaksi `Utang`/`Piutang` dengan transaksi pelunasannya |

### 6.3 Inferensi Model Data (Entity-Relationship Diagram)

```mermaid
erDiagram
    USER ||--o{ ACCOUNT : owns
    USER ||--o{ CATEGORY : customizes
    USER ||--o{ TRANSACTION : records
    USER ||--o{ RECURRING_SCHEDULE : schedules
    USER ||--o{ BUDGET_ITEM : sets_monthly
    USER ||--o{ BUDGET_CYCLE : sets_biweekly
    USER ||--o{ SAVINGS_GOAL : tracks
    USER ||--o{ JOURNAL_EVENT : logs
    USER ||--o{ RECOVERY_SNAPSHOT : backs_up

    ACCOUNT ||--o{ TRANSACTION : "source_account"
    ACCOUNT ||--o{ TRANSACTION : "destination_account"
    ACCOUNT ||--o{ SAVINGS_GOAL : "marker_only"
    CATEGORY ||--o{ TRANSACTION : categorizes
    CATEGORY ||--o{ BUDGET_ITEM : limits
    CATEGORY ||--o{ BUDGET_CYCLE : limits
    RECURRING_SCHEDULE ||--o{ TRANSACTION : triggers
    SAVINGS_GOAL ||--o{ GOAL_CONTRIBUTION : contains
    TRANSACTION ||--o| TRANSACTION : "debt_reference_id"

    USER {
        uuid id PK
        string email
        string name
        string theme "light | dark | system"
        boolean daily_reminder_enabled
        int budget_start_day "1..31"
        boolean gmail_connected
    }

    ACCOUNT {
        uuid id PK
        uuid user_id FK
        string name
        string type "cash | bank | ewallet | credit_card | savings | investment"
        decimal initial_balance
        decimal current_balance
        string status "active | archived"
    }

    CATEGORY {
        uuid id PK
        uuid user_id FK
        string name
        string flow_type "expense | income"
        boolean is_custom
    }

    TRANSACTION {
        uuid id PK
        uuid user_id FK
        string type "expense | income | transfer | debt | receivable | debt_settlement | balance_adjustment"
        date transaction_date
        decimal amount
        uuid account_id FK
        uuid destination_account_id FK
        uuid category_id FK
        string merchant_or_party "Toko / Counterparty"
        string notes
        string source "manual | gmail | recurring"
        date due_date
        uuid debt_reference_id FK "UUID link utang & pelunasan"
        string debt_status "unpaid | paid"
        date settled_at
        uuid recurring_schedule_id FK
    }

    RECURRING_SCHEDULE {
        uuid id PK
        uuid user_id FK
        string name
        string transaction_type "expense | income | transfer"
        decimal amount
        uuid account_id FK
        uuid category_id FK
        string frequency "daily | weekly | monthly | yearly"
        int interval_count "default 1"
        date start_date
        date end_date
        date next_due_date
        boolean auto_create
        boolean is_active
        string merchant
        string notes
    }

    BUDGET_ITEM {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        string cycle_month "YYYY-MM"
        decimal limit_amount
        string notes
    }

    BUDGET_CYCLE {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        int period_days "14"
        date start_date
        date end_date
        decimal limit_amount
        string notes
    }

    SAVINGS_GOAL {
        uuid id PK
        uuid user_id FK
        string name
        decimal target_amount
        date target_date
        uuid linked_account_id FK "Marker only"
        string icon "piggy_bank | target | plane | graduation_cap | home | gift"
        string status "active | achieved | archived"
        string notes
    }

    GOAL_CONTRIBUTION {
        uuid id PK
        uuid goal_id FK
        decimal amount
        date contributed_at
        string notes
    }

    JOURNAL_EVENT {
        bigint id PK
        uuid user_id FK
        uuid transaction_id
        string event_type "created | updated | deleted | restored"
        jsonb payload
        timestamp created_at
    }

    RECOVERY_SNAPSHOT {
        uuid id PK
        uuid user_id FK
        string kind "scheduled | safety"
        int transaction_count
        string sha256_hash
        jsonb snapshot_payload
        timestamp created_at
    }
```

---

## 7. Evaluasi Kritis: Kelebihan, Kekurangan & Rekomendasi Pengembangan

### 7.1 Kelebihan Utama
- **Logika Akuntansi Matang & Jelas:** Pemisahan Transfer/Utang/Piutang dari KPI Pemasukan/Pengeluaran, `Penyesuaian Saldo` otomatis saat edit rekening, prorata anggaran 14 hari, serta `safetySnapshot` sebelum recovery menunjukkan pemikiran rekayasa produk yang sangat rapi.
- **Sangat Kontekstual untuk Indonesia:** Integrasi email BCA/ShopeePay/GoPay, quick-add `+20rb/+50rb/+100rb`, siklus gajian 1–31, dan fitur utang/piutang menjawab kebutuhan nyata sehari-hari.
- **UX Transparan & Minim Friksi:** Penjelasan singkat selalu hadir di titik rawan salah paham (prorata 14 hari, marker target tabungan, dampak pelunasan utang ke saldo).

### 7.2 Kekurangan & Celah yang Ditemukan Saat Pengujian Langsung
1. **Tidak Ada Landing Page / Mode Demo / Tautan Privacy Policy:** Pengunjung baru langsung terblokir layar Google OAuth tanpa melihat gambaran fitur maupun transparansi izin akses Gmail.
2. **Utang & Piutang Belum Mendukung Cicilan (Pelunasan Parsial):** Hanya tersedia status biner `Belum` / `Sudah` (lunas 100%), padahal di dunia nyata utang/piutang sering dibayar bertahap.
3. **Saldo Rekening Arsip Masih Dihitung di `Total Saldo Bersih`:** Tidak ada opsi *"Kecualikan dari total saldo"*, yang berpotensi membingungkan bila pengguna mengarsipkan rekening lama/tutup yang masih menyisakan saldo kecil.
4. **Konfirmasi Hapus Masih Memakai `window.confirm()` Bawaan Browser & Tanpa Tombol Undo di Toast:** Kontras dengan keseluruhan desain modern shadcn/M3 yang rapi.
5. **Transaksi Berulang Bersifat Pengingat Manual:** Meski ada checkbox `Buat otomatis` di halaman edit, catatan kaki menyatakan pencatatan tetap dilakukan manual via `+ Catat sekarang` — potensi ambiguitas ekspektasi pengguna.
6. **Inkonsistensi Detail Kecil:**
   - *Mixed locale:* 17 kategori bawaan masih berbahasa Inggris (`Food & Beverage`, `Salary`, dll.) di tengah UI Bahasa Indonesia.
   - Nada bahasa: `/transactions/recover` memakai kata `"lo"` sementara seluruh aplikasi lain memakai `"kamu"`.
   - Ikon *empty state* `Pengeluaran per kategori` di `/reports` memakai `pie_chart`, tetapi saat terisi grafiknya berupa **horizontal bar chart**.
   - Navigasi desktop tetap memakai *bottom bar* mobile tanpa *sidebar* adaptif.

### 7.3 Blueprint Rekomendasi Jika Membangun Proyek Sendiri
Jika dokumen ini dijadikan acuan untuk membangun aplikasi budgeting di workspace ini:
- **Adopsi fondasi terbaik Budgetku:** 5 tipe transaksi + `debt_reference_id`, `Penyesuaian Saldo`, quick-amount pills, siklus tanggal gajian, Recharts SVG, dan ekspor `.xlsx` terstruktur 11 kolom.
- **Tingkatkan di area celahnya:**
  1. Tambahkan **Landing Page + Sandbox/Demo Mode** dan halaman Privacy Policy.
  2. Dukung **pelunasan parsial/cicilan** untuk Utang & Piutang (riwayat pembayaran bertahap seperti `GoalContribution`).
  3. Tambahkan flag `include_in_net_worth` per rekening (otomatis `false` atau opsional saat diarsipkan).
  4. Ganti `window.confirm()` dengan **AlertDialog** kustom + dukungan **Undo** cepat pada toast penghapusan.
  5. Gunakan **Responsive Dual Shell** (*Bottom Nav* di mobile `< lg`, *Sidebar* di desktop `>= lg`) dan konsistensi lokalisasi 100% Bahasa Indonesia (atau toggle i18n `ID`/`EN`).
