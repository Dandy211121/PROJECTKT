# KAORA · Phase 6C

## A. Ringkasan

Jalur penyimpanan hasil dari server, transaksi sesi dan detail, deduplikasi berdasarkan ID hasil, serta perubahan analitik dan UI sudah diimplementasikan. **Phase 6C berstatus PARTIAL.** Shell Windows dalam sesi ini mendapat WinError 10013 saat mengakses MySQL Laragon. Pengujian tulis berhenti sebelum skema terisolasi dibuat. Migrasi utama belum diterapkan dan penyimpanan biasa masih dinonaktifkan.

## B. Phase 6A–6B yang dipertahankan

Policy C, ResNet18, EfficientNet-B0, kedua centroid, sliding window, kalibrasi spasial, buffer crop, dan rancangan Kaora-App tetap digunakan. SHA-256 file aktif masih sama dengan laporan penutupan sebelumnya. Kualitas model, lokalisasi, duplikasi, nol kandidat dan hitungan buah fisik tetap belum tuntas.

## C. Koneksi dan audit schema

Konfigurasi efektif adalah PyMySQL, `127.0.0.1:3306`, `cocoa_monitor`, charset `utf8mb4`. Pemilik sudah mengonfirmasi MySQL Laragon, autentikasi, schema, dan status backend `ready`. Pada Phase 6A–6B, API live juga mengembalikan ringkasan, riwayat, dan inventaris kamera. Pemeriksaan dalam sesi Phase 6C gagal pada pembukaan soket, sebelum autentikasi. [Audit baca-saja dari shell](phase6c-mysql-audit.json)

`schema.sql` mengharapkan InnoDB dan `utf8mb4_unicode_ci` pada keempat tabel, PK `id` masing-masing, indeks kamera/blok, waktu sesi, pasangan kamera/waktu dan detail/sesi. FK kamera ke blok dan sesi ke kamera menggunakan `SET NULL` ketika induk dihapus, sedangkan detail ke sesi menggunakan `CASCADE`. Ketiganya memakai `ON UPDATE CASCADE`. Definisi kolom, tipe, default, nullability, indeks, constraint, orphan, dan pemilik detail live masih perlu hasil audit di host Laragon.

## D. Provenance dan rekonsiliasi data lama

Data pemilik menunjukkan **4 blok, 5 kamera, 16 sesi dan 10 detail**. Empat sesi seeded mengagregasikan 51/44/37/33 kandidat dengan jumlah 165. Seeder menulis detail contoh 2/3/2/3, sehingga perbedaan 155 adalah desain seed, bukan bukti baris yang hilang. Identitas pemilik 10 detail belum diverifikasi lewat JOIN live. Dua belas unggahan lama bernilai nol dari sesi 5–16. Kode lama dapat menyimpan unggahan kosong, tetapi versi model, parameter dan gambar persis untuk sesi tersebut belum terbukti.

Pengecualian seeded **PASS pada bukti API pemilik** dan lulus lagi pada fixture kueri. Riwayat menandai sesi lama sebagai `legacy`. Sesi lama tampil di Riwayat tanpa masuk ke statistik sesi simpan eksplisit. Penyimpanan baru tidak menafsirkan kandidat sebagai identitas buah yang diverifikasi.

## E. Migrasi minimal

[DDL Phase 6C](../../backend/migrations/phase6c_result_key.sql) menambahkan satu kolom nullable `result_key CHAR(64) ascii_bin` dan satu indeks unik pada `analysis_sessions`. Isi kolom adalah SHA-256 ID hasil acak. Sesi lama tetap NULL dan tidak di-backfill. Empat tabel lama dipertahankan. Kueri baca dapat berjalan sebelum migrasi dan mengelompokkan sesi yang sudah ada sebagai legacy. DDL tidak diterapkan otomatis.

Aktivasi setelah hasil terisolasi lulus, backup tersedia, dan schema live diperiksa. Jika perlu menghentikan penulisan, kembalikan `KAORA_ENABLE_PERSISTENCE=0` dan restart backend. Kolom serta data yang sudah sah tetap dipertahankan. Penghapusan kunci idempotensi akan menghilangkan perlindungan replay untuk hasil yang sudah tersimpan.

## F. Persistensi otoritatif server

`POST /api/v1/results/save` menerima hanya `result_id`. Server mencari hasil cache inferensi yang lolos Policy C, memverifikasi sumber `upload` atau `snapshot`, dimensi dan kotak, kelas, confidence dan probabilitas terhingga, serta referensi kamera bila dikirim. Jumlah per kelas, tipe kematangan, koordinat persentase dan total diturunkan dari detail yang divalidasi. Untuk kamera perangkat browser, UI menyimpan cuplikan tanpa atribusi ke kamera fisik yang dipilih pada inventaris.

Analisis, pratinjau monitor, dan analisis cuplikan tidak melakukan tulis. Pratinjau dan hasil nol kandidat tidak menerima ID simpan. Pengguna menyimpan analisis atau cuplikan dengan aksi tersendiri. Penulisan memerlukan flag opt-in, kolom dan indeks yang tepat, serta kedua tabel tulis InnoDB.

## G. Transaksi dan pengiriman berulang

Header dan seluruh detail berada dalam satu transaksi. Bila ada kegagalan detail, transaksi melakukan rollback. Endpoint mengembalikan ID sesi setelah transaksi selesai commit. Dua permintaan bersamaan untuk ID yang sama bertemu pada kunci unik. Setelah konflik dan rollback, permintaan pengulang membaca sesi yang sudah ada. Replay selama respons hilang, setelah cache habis, atau setelah proses diganti dapat membaca sesi yang sudah committed. Token lama yang belum disimpan tidak dapat dipulihkan setelah TTL 15 menit, eviksi cache 128 entri, atau restart. Retry sebelum token hilang tetap tersedia setelah rollback atau pemulihan database.

## H. Integrasi MySQL aktual

**BLOCKED.** Driver mengembalikan error 2003 dan percobaan TCP langsung WinError 10013. Runner berhenti sebelum pembuatan skema test. Belum ada bukti baru tentang hasil commit, konflik kunci MySQL, rollback MySQL, dan readback HTTP Phase 6C. Skrip terisolasi mencakup konkurensi, rollback, retry, pembacaan ulang, hasil asli jika sampel lokal tersedia, dan replay dengan cache kosong. Fixture buatan di skrip hanya dipakai untuk memeriksa perilaku storage. [Log uji terisolasi](phase6c-mysql-test.txt)

## I. Dashboard dan metrik

- `total_sessions` hanya sesi simpan eksplisit. `legacy_sessions` melaporkan jumlah riwayat lama.
- `total_detected_pods` dipertahankan sebagai nama API lama untuk jumlah **kandidat tersimpan**. UI menggunakan istilah kandidat dan hitungan per kelas.
- Confidence adalah rata-rata historis detail kandidat. Saat tidak ada detail, rata-rata tetap `null`. Nilai ini menggambarkan keyakinan model.
- `health_index` dan `estimated_harvest_kg` sekarang `null`. Proporsi kandidat matang hanya tersedia jika ada kandidat dan tetap menggunakan nama kompatibilitas `harvest_readiness_score`.
- Nilai pohon adalah angka terkonfigurasi dari blok. Dashboard menandainya sebagai **Pohon terkonfigurasi**.

## J. Analitik, Riwayat dan WITA

Angka ringkasan, tren, confidence dan distribusi blok memakai sesi simpan eksplisit. Sesi tanpa blok masuk **Tanpa blok**. Dashboard meminta lima sesi simpan terbaru. Riwayat mengambil maksimal 100 sesi non-seeded dengan urutan `created_at DESC, id DESC`. Filter kematangan berlaku pada 100 sesi yang sudah diterima, dan UI menyatakan batas tersebut. Navigasi antarlayar memuat ulang data dari server sehingga penyimpanan yang sukses akan terlihat saat membuka halaman terkait.

`created_at` adalah Unix epoch detik. Tren 24 jam menggunakan jendela bergulir dan bucket tiga jam yang disejajarkan dengan WITA. Dua ujung dapat berupa bucket parsial. Periode 7/30 hari menggunakan hari kalender WITA, termasuk hari berjalan. Enam bulan mencakup bulan berjalan dan lima bulan sebelumnya. Bucket tanpa hasil berisi nol. Batas tengah malam dan semua periode diuji pada fixture kueri lokal. Pengujian kueri MySQL aktual masih menunggu akses.

## K. Kamera dan kebun

Inventaris memakai kamera dan blok yang sudah ada. Status kamera ditampilkan sebagai status inventaris tersimpan. Telemetri historis mengambil sesi simpan dari kamera yang diminta, tanpa mengambil cadangan dari kamera lain. Kanvas MJPEG diberi label **ARSIP**. Label kamera perangkat emoji tetap mengikuti data yang sudah tersimpan. Pemeriksaan koneksi fisik dan CCTV adalah pekerjaan Phase 6D.

## L. Frontend

Komposisi, warna, logo dan kalibrasi Kaora-App dipertahankan. Simpan memiliki status menunggu, pencegahan klik berulang, pesan error dan sesi committed yang dikonfirmasi server. Error koneksi dapat dicoba ulang. Token kedaluwarsa mengarahkan pengguna melakukan analisis lagi. Uji browser menyimulasikan respons database putus, percobaan ulang, dan pengembalian ID yang berhasil.

## M. Berkas

| Area | Berkas |
| --- | --- |
| Backend | `backend/main.py`, `backend/database.py`, `backend/detection_integrity.py`, `backend/.env.example` |
| Migrasi | `backend/migrations/phase6c_result_key.sql` |
| UI | `src/lib/api.js`, `src/components/common/SaveDetectionAction.jsx`, `HistoryTable.jsx`, `DetectionAnalytics.jsx`, halaman Deteksi, Monitor, Dashboard, Analisis, Riwayat, Kamera dan Kebun |
| Uji | `backend/test_phase6.py`, `backend/test_phase6c.py`, `backend/test_api.py`, `artifacts/phase6/test_mysql_phase6c.py`, `verify-ui.mjs` |

## N. Perintah dan hasil

```powershell
.\.venv\Scripts\python.exe -m py_compile backend/main.py backend/database.py backend/detection_integrity.py backend/test_phase6.py backend/test_phase6c.py artifacts/phase6/test_mysql_phase6c.py
.\.venv\Scripts\python.exe -m unittest backend.test_phase6 backend.test_phase6c -v
.\.venv\Scripts\python.exe backend/test_api.py
npm run build
$env:KAORA_BROWSER_OUTPUT = 'artifacts/phase6/phase6c-browser.json'
$env:KAORA_SCREENSHOT_OUTPUT = 'artifacts/phase6/phase6c-ui.jpg'
node artifacts/phase6/verify-ui.mjs
.\.venv\Scripts\python.exe artifacts/phase6/audit_mysql_readonly.py
.\.venv\Scripts\python.exe artifacts/phase6/test_mysql_phase6c.py --isolated
```

Kompilasi Python, 15 uji backend, skrip regresi lama, build produksi, dan lima kelompok uji Playwright lulus. Uji backend mencakup kandidat asli dari snapshot yang lulus validator penyimpanan. Uji analytics lokal memakai fixture SQL di SQLite. Pengujian browser memakai respons yang diintersep. Uji MySQL terisolasi berhenti dengan kode 2 sebelum pembuatan skema.

[Regresi Python](phase6c-regression.txt) · [Skrip regresi lama](phase6c-legacy.txt) · [Build](phase6c-build.txt) · [Browser dengan respons fixture](phase6c-browser.json)

## O. Verifikasi pada host Laragon

Jalankan dari root PROJECTKT. Skrip audit tidak menampilkan kredensial. Akun test perlu izin membuat dan menghapus schema test yang dibuat runner sendiri. Hentikan prosedur aktivasi jika runner tidak lulus.

```powershell
Test-NetConnection 127.0.0.1 -Port 3306
.\.venv\Scripts\python.exe artifacts/phase6/audit_mysql_readonly.py |
  Tee-Object mysql-owner-audit.json
.\.venv\Scripts\python.exe artifacts/phase6/test_mysql_phase6c.py --isolated
```

Setelah memeriksa audit dan uji terisolasi, gunakan akun MySQL terkonfigurasi. Simpan backup di lokasi di luar repo. Isi `$dbUser` dengan nama akun yang digunakan di Laragon. Opsi `-p` meminta kata sandi secara interaktif.

```powershell
$dbUser = Read-Host 'Nama akun MySQL'
$backup = Join-Path $env:USERPROFILE 'cocoa_monitor-before-phase6c.sql'
if (Test-Path $backup) { throw 'Pilih nama backup baru.' }
mysqldump --host=127.0.0.1 --port=3306 --user=$dbUser -p --single-transaction --no-tablespaces --result-file="$backup" cocoa_monitor
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $backup) -or (Get-Item $backup).Length -eq 0) { throw 'Backup belum tersedia.' }
Get-Content -Raw backend/migrations/phase6c_result_key.sql |
  mysql --host=127.0.0.1 --port=3306 --user=$dbUser -p cocoa_monitor
if ($LASTEXITCODE -ne 0) { throw 'Migrasi belum berhasil.' }
.\.venv\Scripts\python.exe artifacts/phase6/audit_mysql_readonly.py
```

Setelah DDL terverifikasi, set `KAORA_ENABLE_PERSISTENCE=1` di konfigurasi backend, restart backend, analisis satu foto yang memang ingin disimpan, lalu tekan **Simpan Hasil Deteksi** sekali. Periksa ID sesi yang ditampilkan dan kesesuaiannya pada `GET /api/v1/analytics/history?limit=5&saved_only=true`, ringkasan, empat periode tren, dan output audit detail. Langkah tersebut adalah penulisan produksi yang disengaja setelah gate uji terpenuhi. Runner otomatis sendiri memakai schema baru bernama `kaora_phase6c_test_…` dan pembersihan hanya menyasar schema yang berhasil dibuat oleh runner.

## P. Status penerimaan dan persiapan Phase 6D

| Pemeriksaan | Status |
| --- | --- |
| Koneksi MySQL live | VERIFIED pada host pemilik, BLOCKED dari shell agen |
| Kompatibilitas schema dan provenance lama | PARTIAL |
| Pengecualian seeded | PASS |
| Implementasi simpan otoritatif | PARTIAL, implementasi dan uji aplikasi tersedia |
| Tulis MySQL aktual | BLOCKED |
| Konsistensi transaksi dan cegah duplikasi | PARTIAL, komit dan replay live menunggu MySQL terisolasi |
| Penolakan hasil palsu | VERIFIED |
| Dashboard, Analitik, Riwayat dan integritas metrik | PARTIAL, kueri fixture dan UI lulus, verifikasi Phase 6C live masih tertunda |
| Agregasi WITA | PARTIAL, batas bucket diuji dengan fixture lokal |
| Preservasi visual dan build frontend | VERIFIED pada pengujian browser, build PASS |
| Regresi | PARTIAL, rangkaian lokal lulus dan integrasi live diblokir |
| Kualitas deteksi | PARTIAL |
| Validasi akhir kebijakan produksi | PENDING |
| Kamera fisik dan CCTV | PENDING_PHASE_6D |
| Phase 6C | PARTIAL |
| Otorisasi Phase 6D | PENDING_OWNER_REVIEW |
