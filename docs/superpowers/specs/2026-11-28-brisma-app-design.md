# Design Doc: BRISMA Bank Web Application (Tahap 2 — Portal Nasabah)

Tanggal: 2026-11-28
Status: Approved (2026-11-28)

## 1. Tujuan & Konteks
Membangun **Aplikasi Web Nasabah BRISMA Bank (`app.html`)** sebagai pasangan interaktif dari **Website Publik BRISMA Bank** (`index.html`, `produk.html`) yang sudah selesai pada Tahap 1. Proyek ini ditujukan untuk presentasi tugas kuliah/penilaian dosen dan di-hosting secara statis melalui **GitHub Pages** tanpa server backend maupun database terpusat.

## 2. Ruang Lingkup (Goals, Non-Goals, Anti-Goals)
### Goals
- Mengganti teks `Layanan 1500-888` di pojok kanan atas *navbar* `index.html` dan `produk.html` menjadi **ikon smartphone tunggal** (`20px`, tanpa teks) menuju `./app.html`.
- Menyediakan gerbang masuk simulasi tanpa upload dokumen fisik: **1-klik Masuk Akun Demo** (sudah berisi saldo & mutasi awal) atau **Daftar Akun Baru Ringkas**.
- Menyediakan 6 menu utama dalam tata letak **Desktop-first** (Sidebar Kiri Deep Burgundy + Workspace Terang Ivory/Putih, mengikuti struktur 2 referensi dashboard pengguna):
  1. **Ringkasan (Dashboard):** Total saldo, kartu debit virtual BRISMA Burgundy-Gold, daftar rekening aktif, tombol aksi cepat (`Setor Dana`, `Transfer`, `Bayar Tagihan`), 2 grafik ringkas (`stacked bar` proporsi simpanan + `bar chart` arus dana), dan 5 mutasi terbaru.
  2. **Rekening & Produk Saya:** Kelola rekening aktif dan **Buka Rekening / Ajukan Produk Baru** (`BRISKO`, `BRISTO`, `BRISGO`, `BRIKIT`), termasuk aksi pencairan/break deposito BRISTO.
  3. **Setor Dana / Menabung:** Tambah saldo ke BRISKO/BRISGO dengan pilihan metode bayar simulasi (`Virtual Account`, `QRIS`, `Transfer BI-FAST`).
  4. **Transfer Dana:** Transfer antar rekening milik sendiri (BRISKO ↔ BRISGO) atau ke rekening tujuan bank lain.
  5. **Bayar Tagihan:** Pembayaran simulasi untuk `Listrik PLN`, `Pulsa & Paket Data`, `Internet / Wi-Fi`, `PDAM`, serta `Cicilan BRIKIT`.
  6. **Riwayat Mutasi Lengkap:** Tabel transaksi lengkap dengan pencarian, filter jenis/rekening, dan paginasi.
- Menyediakan kontrol **Simulasi `+1 Hari` dan `+7 Hari`** di header workspace untuk mendemonstrasikan pencairan bunga harian (*daily compounding*) BRISKO secara langsung, serta tombol **Reset Data Demo**.
- Menyimpan seluruh state nasabah, rekening, dan mutasi di **`localStorage`** browser.
- Mematuhi aturan **Hallmark (`--scope app`)** dan **UI/UX Pro Max** (1 set ikon SVG Lucide-style terpusat, kontras WCAG, fokus keyboard, 4 state data, *one-accent discipline* dengan Burgundy + Putih + Champagne Gold terukur di logo & kartu virtual).

### Non-Goals
- Backend server, REST API, atau database terpusat antar perangkat (dibatasi oleh GitHub Pages statis).
- Autentikasi kata sandi/OTP produksi atau unggah dokumen e-KTP/NPWP di aplikasi (persyaratan dokumen cukup di `produk.html`).
- Optimasi tampilan *mobile* / HP (pengguna secara eksplisit meminta fokus Desktop terlebih dahulu pada tahap ini).

### Anti-Goals
- Menggunakan diagram *donut*, *pie*, atau *gauge* (melanggar `hallmark/references/data-viz.md`).
- Menggunakan emoji sebagai ikon, ikon di dalam kotak berwarna dekoratif, atau warna literal di luar `tokens.css`.
- Menampilkan formulir sukses palsu tanpa memperbarui saldo/ledger nyata di state aplikasi.

## 3. Pendekatan Teknologi yang Dipilih
| Opsi | Ringkasan | Trade-off | Keputusan |
| :--- | :--- | :--- | :--- |
| **Opsi 1: Modular Vanilla HTML/CSS/JS + `localStorage`** | Menambahkan `app.html`, `app.css`, dan modul JS (`icons.js`, `store.js`, `charts.js`, `app.js`) di sebelah Website Publik yang sudah lulus Hallmark. | Tidak ada komponen reaktif bawaan framework, namun nol *build step*, langsung jalan di GitHub Pages, dan langsung berbagi `tokens.css`/`base.css`. | **Dipilih** |
| **Opsi 2: React + Vite SPA** | Menulis ulang Website Publik & Aplikasi ke React + `HashRouter` + GitHub Actions build. | State UI kompleks lebih deklaratif, namun memerlukan build pipeline, konfigurasi base path GitHub Pages, dan konversi ulang halaman Tahap 1. | Tidak dipilih |

## 4. Arsitektur File & Modul
Di dalam `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\`:
- `index.html`, `produk.html`, `styles.css` — Pembaruan kecil di navbar: mengganti `.nav-hotline` teks `Layanan 1500-888` menjadi `<a class="nav-app-link" href="./app.html" aria-label="Buka Aplikasi BRISMA">` berisi ikon smartphone SVG.
- `tokens.css` — Menambah token status aplikasi bila diperlukan (`--color-success-soft`, `--color-error-soft`, `--color-warning`, `--color-warning-soft`, `--color-sidebar-active`) tanpa merusak token Tahap 1.
- `app.html` — Shell HTML aplikasi Desktop (Gerbang Masuk + Sidebar + Header Workspace + Area Konten + Modal/Drawer sekunder hanya bila perlu).
- `app.css` — CSS khusus `--scope app` (dimulai dengan Hallmark stamp `shape: app screen`), kontrol tinggi `36px–40px` (`44px` hit target), tabel penuh, state loading/empty/error.
- `js/icons.js` — Pustaka ikon SVG Lucide-style tunggal (`24×24` viewBox, `stroke-width: 1.75`, fungsi `icon(name, size)`), mencakup seluruh ikon yang telah disepakati (`smartphone`, `dashboard`, `wallet`, `deposit`, `transfer`, `receipt`, `history`, `globe`, `logout`, `calendar`, `reset`, `search`, `plus`, `eye`, `eyeOff`, `card`, `qr`, `bank`, `pln`, `wifi`, `pdam`, `phone`, `check`, `clock`, `alert`).
- `js/store.js` — State management `localStorage` (`brisma_bank_app_v1`), akun demo awal (*seed*), aturan produk perbankan:
  - **BRISKO:** bunga cair harian (`saldo < 150.000.000` → `2,5% p.a / 365`; `saldo >= 150.000.000` → `3,5% p.a / 365`). Bunga masuk ke saldo dan tercatat di mutasi tiap simulasi hari.
  - **BRISTO:** penempatan minimal `Rp 1.000.000` dari saldo BRISKO/BRISGO; tenor `3/6/9/12` bulan (`5,5%/6,0%/6,5%/7,0% p.a`); opsi cair jatuh tempo (pokok + bunga potong PPh 20% jika nominal > Rp 7.500.000) atau cair cepat/*break* (penalti `0,5%` pokok, tanpa bunga).
  - **BRISGO:** setoran awal minimal `Rp 500.000` (Perorangan) atau `Rp 1.000.000` (Usaha) dari saldo awal saat pendaftaran atau rekening sumber.
  - **BRIKIT:** plafon `Rp 5.000.000 – Rp 200.000.000`, tenor `6/12/24/36` bulan, bunga flat `0,85%/bln`, provisi `1% + Rp 100.000` admin dipotong saat pencairan bersih ke rekening BRISKO/BRISGO; cicilan bulanan dibayar lewat *Bayar Tagihan*.
- `js/charts.js` — Generator inline SVG sesuai `hallmark/references/data-viz.md`:
  1. *Stacked Horizontal Bar* proporsi simpanan (Tabungan BRISKO, Deposito BRISTO, Giro BRISGO).
  2. *Grouped Bar Chart* arus dana masuk vs keluar (maksimal 6 periode/kategori, baseline 0, `tabular-nums`, tanpa efek 3D/gradient/donut/gauge).
- `js/app.js` — Router state via hash/URL query (`?view=ringkasan|rekening|setor|transfer|tagihan|mutasi`), event handlers, validasi inline (`aria-invalid` + `aria-live`), sensor saldo (`Eye/EyeOff`), dan simulasi maju hari.

## 5. Urutan & Aturan Visual (Opsi 2 Warna + Hallmark App Scope)
- **Palet:** Sidebar & Kartu Virtual memakai Deep Burgundy (`--color-field-deep` / `--color-field`); kanvas kerja memakai Warm Ivory (`--color-paper`) & tinted well (`--color-paper-2`); tombol aksi utama memakai Burgundy solid (`--color-accent`); **Champagne Gold (`--color-gold`)** dibatasi hanya pada logo/indikator aktif sidebar, chip kartu virtual BRISMA, dan penanda aksi *Simulasi +1 Hari*.
- **Tipografi:** Skala tetap (`--text-sm`, `--text-md`, `--text-lg`, `--text-xl`) dengan `font-variant-numeric: tabular-nums` di seluruh angka saldo, bunga, dan tabel mutasi. Tanpa eyebrow dan tanpa huruf kapital berjarak (*tracked caps*) pada label/header tabel.
- **4 State Data:** Setiap panel data mendukung state `full`, `empty` (pesan jelas + 1 tombol aksi), `error` (pesan kesalahan + pemulihan), dan `loading` (indikator singkat saat aksi simulasi hari / reset jika diperlukan).
- **Verifikasi:** Menjalankan `sloplint.mjs index.html produk.html --genre editorial` dan `sloplint.mjs app.html --scope app --genre editorial` hingga `0 FAIL, 0 REFLEX`.

## 6. Yang Masih Diserahkan ke Implementer (Builder)
- Nilai nama nasabah/rekening demo *seed* yang wajar (contoh: Budi Santoso, nomor rekening simulasi, dan 6 transaksi awal yang jumlah saldonya konsisten secara matematis).
- Pemilihan struktur HTML detail untuk paginasi tabel mutasi (misal 8 baris per halaman).
