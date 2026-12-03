# KAORA Phase 5H

## A. Ringkasan

PROJECTKT memakai susunan visual Kaora-App untuk Dashboard, Deteksi, Analisis, Monitor, Kebun, Kamera, Riwayat, dan Pengaturan. Jarak antarbagian menggunakan 16–24 px dan isi halaman memiliki batas lebar 1.320 px dengan gutter 16–32 px. Footer berada di luar konten utama, membentang selebar halaman, dan mengelompokkan navigasi aktif tanpa panel ajakan yang berbentuk kotak.

## B. Referensi

Audit menggunakan `Kaora-App.zip` lokal yang berukuran sama dengan lampiran `Kaora-App(2).zip` (451.945.600 byte). SHA-256 semua file `src/`, `public/`, dan `index.html` pada folder pembanding cocok dengan isi ZIP. Hero dan empat gambar sosial yang dipakai PROJECTKT juga cocok. Empat ikon KPI berasal dari ZIP. File referensi tidak diedit.

## C. Audit CSS

Urutan impor aktual adalah tema KAORA, gaya fungsional media, CSS referensi, gaya fungsional kalibrasi, lalu penyesuaian layout PROJECTKT. Perbandingan dengan `styles.css` asli menemukan perubahan sebelumnya pada jarak kolom footer dan fallback ikon sosial dalam `kaora-reference.css`. Penyesuaian tahap ini diletakkan di `project-layout.css`. Gaya lama `index.css` tidak diimpor ulang karena juga memuat aturan layout dan token global. `detection.css` dimuat sebelum referensi agar aturan presentasi umum tetap mengikuti desain Kaora-App. `calibration.css` memulihkan posisi dan hit area kontrol ROI.

## D. Perbandingan per halaman

| Halaman | Hasil | Perbedaan yang terlihat |
| --- | --- | --- |
| Shell dan footer | DIFFERENT | Navbar mengikuti referensi. Footer penuh dengan tautan PROJECTKT dan ajakan tanpa kotak. |
| Dashboard | MATCHED_WITH_FUNCTIONAL_EXCEPTION | Hero asli, ikon KPI, area chart bertumpuk, distribusi bar, monitor, dan tabel ringkas. Empat indikator mewakili kelas yang tersedia. |
| Deteksi Kakao | MATCHED_WITH_FUNCTIONAL_EXCEPTION | Panel gelap serta panduan dua kolom mengikuti referensi. Tindakan menggunakan alur ROI PROJECTKT. |
| Kalibrasi | MATCHED_WITH_FUNCTIONAL_EXCEPTION | Pratinjau potret memakai gambar yang sama. Kaora-App menampilkan panduan posisi. PROJECTKT memakai bingkai yang dapat digeser dan diubah ukurannya. |
| Analisis Deteksi | MATCHED_WITH_FUNCTIONAL_EXCEPTION | KPI, distribusi horizontal, kartu confidence, dan grafik sesi. Satu sesi PROJECTKT dapat mencakup beberapa buah. |
| Monitor Perangkat | MATCHED_WITH_FUNCTIONAL_EXCEPTION | Panel media mempertahankan akses kamera browser dan telemetri PROJECTKT. |
| Kebun dan Blok | MATCHED_WITH_FUNCTIONAL_EXCEPTION | Kartu kebun merangkum deteksi yang terhubung ke blok melalui kamera. |
| Kamera | MATCHED_WITH_FUNCTIONAL_EXCEPTION | Akses kamera perangkat dan inventaris mengikuti daftar kamera dari API PROJECTKT. |
| Riwayat | MATCHED_WITH_FUNCTIONAL_EXCEPTION | Ringkasan, filter kematangan, dan tabel menggunakan hingga 100 sesi terbaru. Belum ada API detail atau paginasi riwayat. |
| Pengaturan | MATCHED_WITH_FUNCTIONAL_EXCEPTION | Susunan panel mengikuti referensi. Status mengikuti respons kesiapan PROJECTKT. |

Klasifikasi di atas menyatakan kesesuaian susunan dan gaya dengan pengecualian fungsional. Perbandingan tidak menyatakan kesamaan piksel.

## E. Analitik dari hasil deteksi

- Dashboard menampilkan jumlah buah tersimpan, kematangan per periode, distribusi per blok, dan lima sesi terbaru.
- Halaman Analisis menampilkan jumlah sesi, jumlah buah per kelas, rata-rata confidence historis, dan tren jumlah sesi.
- Filter memakai 24 jam, 7 hari, 30 hari, atau 6 bulan. Agregasi memakai WITA. Riwayat menampilkan waktu dalam WITA.
- Summary, trend, dan history mengecualikan sesi dengan sumber `seeded`. Hasil tanpa pasangan blok dikelompokkan sebagai **Tanpa blok** di Dashboard.
- Loading, kegagalan koneksi, dan hasil kosong memiliki tampilan berbeda. Halaman yang membaca data memberikan tombol coba lagi ketika permintaan gagal.

## F. Alur PROJECTKT

Foto JPG, PNG, dan WebP diperiksa sebelum pratinjau. Pengguna dapat menggeser area, mengatur ukuran, mereset bingkai, dan mengganti foto. Konfirmasi mengirim koordinat ternormalisasi melalui API ROI PROJECTKT. Akses sliding window tersedia dari bagian **Analisis eksperimental** dengan parameter PROJECTKT. Tombol simpan tetap tidak aktif untuk hasil kondisional. Data produksi baru akan terhitung setelah diterima oleh alur penyimpanan sah yang tersedia di backend.

## G. Responsivitas

Pengukuran Chromium mencakup 1440 × 900, 1280 × 800, 768 × 1024, 390 × 844, dan 320 × 740. [dimensions.json](test-results/dimensions.json) mencatat lebar dokumen, lebar konten, padding, dan posisi footer untuk 40 pasangan halaman. Semua rute PROJECTKT berada dalam lebar viewport pada state yang dibandingkan. Tabel dengan kolom panjang dapat digulir di dalam panel.

## H. Interaksi browser

[browser.json](test-results/browser.json) memuat hasil Playwright. Pemeriksaan mencakup Kelola, navigasi desktop dan mobile, refresh URL, periode grafik, tooltip, distribusi, filter riwayat, pemuatan ulang setelah error, unggahan valid dan rusak, penggantian foto, reset, drag dan resize ROI, batas area, serta payload multipart. Koordinat dari gambar lanskap, potret, dan persegi dibandingkan dengan posisi serta dimensi bingkai yang terukur. Uji juga memeriksa pencegahan pengiriman ganda, kondisi model berbeda pendapat, respons gagal, hasil lama, akses sliding window, dan tombol simpan yang dinonaktifkan.

Di lingkungan ini Chromium tidak dapat mengakses localhost melalui soket. Playwright memuat build Vite kedua aplikasi melalui intersepsi berkas dan memakai fixture API terisolasi. Kamera fisik, MySQL melalui browser, dan pengiriman HTTP langsung ke inferensi belum termasuk hasil pengujian ini.

## I. Perintah verifikasi

Build produksi dan kompilasi Python lulus. Playwright menghasilkan 11 kelompok uji lulus dan 0 gagal. Skrip regresi backend mencatat 10 pemeriksaan lulus dan 3 pemeriksaan diblokir karena koneksi MySQL. Uji terpisah memanggil handler ROI dengan checkpoint asli, menghasilkan prediksi kondisional, dan memastikan handler simpan menolaknya dengan HTTP 503.

Jalankan dari root PROJECTKT. `KAORA_REFERENCE` dapat dipakai jika folder Kaora-App berada di lokasi lain. `KAORA_CHROMIUM` dapat menunjuk ke Chromium lokal jika executable bawaan Playwright tidak ditemukan.

```powershell
npm run build
.\.venv\Scripts\python.exe -m py_compile backend/main.py backend/database.py backend/test_api.py
.\.venv\Scripts\python.exe backend/test_api.py
node artifacts/phase5-visual-parity/verify.mjs
.\.venv\Scripts\python.exe artifacts/phase5-visual-parity/compare.py
.\.venv\Scripts\python.exe -u artifacts/phase5-visual-parity/check_backend.py
git diff --check -- backend src/App.jsx src/lib/api.js src/main.jsx src/components src/pages src/styles/project-layout.css
```

Bukti tersedia dalam [build frontend](test-results/frontend-build.txt), [regresi backend](test-results/backend-regression.txt), [inferensi backend](test-results/backend-inference.txt), dan [hasil browser](test-results/browser.json).

## J. Indeks tangkapan layar

`reference/`, `integrated/`, dan `comparison/` memakai nama `<rute>-<lebar>.jpg`. Nama rute dan rincian viewport tersedia di [dimensions.json](test-results/dimensions.json).

| Pratinjau | Bukti |
| --- | --- |
| Dashboard desktop, keadaan kosong | [Perbandingan 1440 px](comparison/dashboard-1440.jpg) |
| Dashboard dengan data uji dan footer | [PROJECTKT 1440 px](integrated/dashboard-data-1440.jpg) |
| Dashboard saat database tidak tersedia | [PROJECTKT 1440 px](integrated/dashboard-database-offline-1440.jpg) |
| Analisis dengan data uji | [PROJECTKT 1440 px](integrated/analisis-data-1440.jpg) |
| Deteksi awal | [Perbandingan 1280 px](comparison/deteksi-1280.jpg) |
| Kalibrasi foto potret | [Perbandingan 390 px](comparison/kalibrasi-potret-390.jpg) |
| Hasil kondisional | [PROJECTKT 390 px](integrated/hasil-kondisional-390.jpg) |
| Inferensi sedang berjalan dan ditolak API | [Memproses](integrated/deteksi-memproses-1280.jpg) · [Gagal](integrated/deteksi-error-1280.jpg) |
| Kelola dan menu mobile | [Kelola 1440 px](integrated/kelola-terbuka-1440.jpg) · [Menu 390 px](integrated/menu-mobile-terbuka-390.jpg) |
| Monitor, Kamera, Kebun, Riwayat, dan Pengaturan | [Monitor](comparison/monitor-768.jpg) · [Kamera](comparison/kamera-390.jpg) · [Kebun](comparison/kebun-1280.jpg) · [Riwayat](comparison/riwayat-390.jpg) · [Pengaturan](comparison/pengaturan-320.jpg) |

## K. Berkas utama

- Shell dan tampilan bersama pada `src/App.jsx`, `src/main.jsx`, `src/styles/project-layout.css`, `src/components/layout/`, dan `public/images/kpi/`.
- Analitik dan riwayat pada `src/lib/api.js`, `src/hooks/useDetectionData.js`, `src/components/common/`, `src/components/charts/TrendChart.jsx`, dan `src/pages/`.
- Query analitik dan cakupan regresi pada `backend/database.py`, `backend/main.py`, dan `backend/test_api.py`.
- Bukti dan skrip verifikasi pada `artifacts/phase5-visual-parity/`.

## L. Kendala tersisa

Soket ke MySQL diblokir di lingkungan pengujian. Uji database terisolasi telah ditambahkan ke regresi yang ada, tetapi eksekusi bagian itu menunggu akses MySQL. Cocoa verifier aktual masih `NOT_READY`. Perlindungan hasil kondisional berlaku di browser dan server.

## M. Status penerimaan

| Pemeriksaan | Status |
| --- | --- |
| Shell, Dashboard, Deteksi, Kalibrasi, dan halaman lain | PARTIAL untuk paritas visual. Susunan dibandingkan dengan referensi dan memiliki pengecualian fungsional seperti di tabel D. |
| Responsif | VERIFIED untuk ukuran dan state yang dicatat. |
| Interaksi browser | PASS. Sebelas kelompok uji menggunakan fixture API. |
| Akurasi ROI | VERIFIED untuk area gambar ke payload multipart. Koneksi browser langsung ke backend tidak tersedia. |
| Preservasi fitur | PARTIAL. Uji browser terisolasi dan regresi backend tersedia. Kamera fisik dan MySQL aktual belum diuji. |
| Frontend production build | PASS |
| Cocoa verifier aktual | NOT_READY |
| Penyimpanan produksi | BLOCKED |
| Penerimaan visual dan otorisasi Phase 6 | PENDING_OWNER_REVIEW |
