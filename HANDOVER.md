# Panduan Handover Frugalcial

Dokumen ini dibuat supaya siapa pun (termasuk yang tidak terbiasa dengan hal teknis) bisa langsung paham apa itu **Frugalcial**, cara mencoba aplikasinya, cara mengubahnya pakai AI (*vibe coding*), dan daftar PR yang masih perlu dibereskan bersama.

---

## 1. Apa Itu Frugalcial?

**Frugalcial** adalah aplikasi pengatur pengeluaran harian dengan konsep **meteran kuota** (mirip kuota internet atau token AI):
- Setiap pagi kuota harianmu mulai dari **100%**.
- Setiap kali jajan atau bayar sesuatu, persentase kuotanya turun secara langsung, jadi kamu tahu batas aman hari ini sebelum kebablasan.
- Semua catatan keuangan disimpan **langsung di perangkat sendiri** (HP atau browser), tidak dikirim ke server developer, dan tanpa iklan/pelacak (*zero-telemetry*).

---

## 2. Fitur yang Sudah Jadi

Aplikasi sudah dibangun lengkap untuk Android dan Web (versi `1.1.0`) dengan gaya visual **Forest Pulse** (tema hijau lembut):

1. **Layar Awal (Onboarding)** — Atur target kuota harian pertamamu (bisa pakai preset cepat atau hitung otomatis dari gaji/budget bulanan dibagi 30).
2. **Tab Kuota (Layar Utama)** — Menampilkan kartu kuota harian yang sedang berjalan, tombol ikon mata untuk menyembunyikan angka saldo di tempat umum, strip kalender 5 hari, daftar transaksi hari ini, serta kartu konfirmasi 1-ketuk jika ada notifikasi bank masuk.
3. **Tombol `+` (Catat Transaksi)** — Input cepat pengeluaran/pemasukan dengan keypad angka khusus (ada tombol cepat `000`) dan 5 kategori: **Jajan, Makan, Transport, Tagihan, Lainnya**.
4. **Tab Analitik** — Grafik hari dan jam yang paling sering boros, kotak kebiasaan 14 hari (*pulse grid*), dan daftar kategori yang paling "bocor halus".
5. **Tab Setelan** — Ubah kuota harian, pilih aturan sisa kuota tengah malam (*Simpan ke Safe Savings*, *Akumulasi ke besok*, atau *Tanya Tiap Hari*), atur ukuran teks, ekspor/pulihkan file backup terenkripsi (`.frugalcial`), dan opsi sinkronisasi Google Drive pribadi.
6. **Fitur Khusus Android** — Bisa membaca notifikasi transaksi secara otomatis langsung di HP (mendukung aturan awal untuk **BCA Mobile, myBCA, blu by BCA, Livin' by Mandiri, BRImo, SeaBank, Bank Jago, GoPay, DANA, OVO, dan ShopeePay**) serta menyediakan **Widget layar depan HP**.

---

## 3. Cara Menjalankan & Melihat Aplikasi di Laptop

Kalau mau melihat tampilan dan mencoba alurnya lewat browser laptop:

1. Buka folder proyek ini di terminal atau editor kode (VS Code / Antigravity).
2. Jalankan perintah ini sekali saja di awal untuk memasang bahan-bahan aplikasi:
   ```bash
   npm install
   ```
3. Jalankan perintah ini untuk membuka aplikasi di browser:
   ```bash
   npm run web
   ```

> **Catatan penting:** Tampilan, catat manual, analitik, dan ekspor file backup bisa langsung dicoba di browser. Namun fitur **baca notifikasi bank otomatis** dan **widget HP** hanya bisa bekerja jika aplikasi di-build langsung menjadi aplikasi Android (`npx expo run:android`), dan tidak bisa jalan lewat aplikasi Expo Go biasa.

---

## 4. Panduan Vibe Coding (Ubah Aplikasi Pakai AI)

Kamu tidak perlu mengerti koding untuk mengubah tampilan, teks, atau menambah ide baru. Cukup beri tahu AI file mana yang ingin diubah.

### Peta Lokasi File (Tinggal Sebut ke AI)

| Kalau kamu ingin mengubah... | Minta AI buka file ini |
| --- | --- |
| **Warna, font, atau gaya desain keseluruhan** | `DESIGN.md` dan `src/ui/theme.ts` |
| **Tampilan Layar Utama (Tab Kuota)** | `app/(tabs)/index.tsx` |
| **Tampilan Grafik & Kebiasaan (Tab Analitik)** | `app/(tabs)/insights.tsx` |
| **Tampilan Pengaturan & Backup (Tab Setelan)** | `app/(tabs)/settings.tsx` |
| **Tampilan Catat Transaksi (`+`)** | `app/add-transaction.tsx` |
| **Tampilan Layar Sambutan Awal** | `app/onboarding.tsx` |
| **Daftar & ikon kategori (Jajan, Makan, dll.)** | `src/ui/categories.tsx` |
| **Daftar bank & e-wallet yang dikenali otomatis** | `src/parser/defaultRules.json` |

### 4 Aturan Main Saat Menyuruh AI

Supaya perubahanmu aman dan tidak merusak bagian lain, selalu ingat 4 hal ini:

1. **Jangan pasang pelacak atau server luar:** Tegaskan ke AI bahwa aplikasi ini harus tetap *zero-telemetry* (semua data keuangan hanya di perangkat pengguna).
2. **Jangan utak-atik rumus hitung kuota atau struktur database sendirian:** Kalau memang butuh mengubah cara hitung kuota atau database (`src/ledger/` atau `src/db/`), diskusikan dulu atau minta AI jelaskan dampaknya sebelum setuju.
3. **Selalu minta AI cek ulang setelah mengedit:** Setiap selesai minta perubahan, tutup dengan perintah ke AI: *"Tolong jalankan `npm run typecheck` dan `npm test` untuk pastikan tidak ada yang error."*
4. **Simpan perubahan secara bertahap:** Minta AI buat *branch* terpisah untuk eksperimen besar agar `main` tetap bersih dan aman.

### Contoh Prompt Siap Pakai untuk AI

- **Ubah teks atau tampilan:**
  > *"Buka `app/(tabs)/index.tsx`. Saya ingin mengubah kalimat di kartu kosong kuota hari ini menjadi lebih santai dan ramah. Tolong sesuaikan juga warnanya mengikuti aturan di `DESIGN.md`. Setelah selesai, jalankan `npm run typecheck`."*
- **Tambah kategori pengeluaran baru:**
  > *"Saya ingin menambah kategori baru bernama 'Hobi' dengan ikon yang cocok. Tolong cek `src/ui/categories.tsx` dan bagian lain yang terkait (seperti schema dan komponen UI), lalu jalankan `npm run typecheck` dan `npm test`."*
- **Perbaiki bug atau error yang muncul:**
  > *"Saat saya klik [nama tombol], muncul [jelaskan kejadiannya]. Tolong cari penyebabnya, perbaiki secukupnya tanpa mengubah fitur lain, lalu jalankan verifikasi."*

---

## 5. PR & Masalah yang Masih Dihadapi Sekarang (Untuk Dibagi Tugas)

Berikut kondisi proyek saat diserahkan ke `main` agar mudah didelegasikan:

1. **Ada 1 Tes Otomatis yang Gagal Karena Tanggal (`app/__tests__/screens.test.tsx`)**
   - Status cek kode saat handover: `npm run typecheck` **lolos semua**, dan `npm test` lolos **15 dari 16 file tes (100 dari 101 skenario)**.
   - 1 skenario di `app/__tests__/screens.test.tsx` (baris ~463) gagal karena tes tersebut mengunci tanggal contoh `9 Desember 2026`, sedangkan penyedia data (`LedgerProvider`) membaca tanggal hari ini dari sistem (`15 Desember 2026`).
   - *Pembagian tugas:* Bagian teknis ini mudah dibereskan oleh Daffa atau AI (cukup menyamakan tanggal tes dengan `LedgerProvider`).
2. **Sinkronisasi Google Drive Butuh Client ID Resmi**
   - Fitur backup ke Google Drive pribadi sudah ada di kode, tetapi pengguna/developer harus memasukkan **Google Cloud OAuth Client ID** sendiri di menu Setelan (khususnya jika ingin dibagikan ke pengguna umum/Android APK).
3. **Beberapa Link di Menu Setelan Masih Placeholder**
   - Di `app/(tabs)/settings.tsx`, link donasi (Saweria & Ko-fi), link lapor bug (GitHub Issues), dan link pembaruan otomatis aturan notifikasi bank (`frugalcial-rules`) masih memakai alamat contoh. Perlu diganti ke akun resmi kalian sebelum aplikasi dirilis ke publik.
4. **Uji Coba Langsung di HP Android Nyata**
   - Aturan baca notifikasi untuk 10+ bank/e-wallet sudah ditulis dan dites dengan contoh teks, tetapi tetap perlu dicoba langsung di HP Android asli dengan notifikasi beneran dari aplikasi bank masing-masing (untuk memastikan kata-kata notifikasi asli tidak meleset).
5. **Rencana Online-kan Versi Web (Deploy)**
   - Jika ingin versi Web bisa dibuka lewat link internet, gunakan **Vercel** (`vercel.json` sudah siap) atau **Cloudflare Pages** (`public/_headers` sudah siap). **Jangan gunakan GitHub Pages** karena penyimpanan database lokal di browser butuh aturan keamanan khusus (*COOP/COEP headers*) yang tidak didukung GitHub Pages.
