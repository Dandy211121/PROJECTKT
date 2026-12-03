# KAORA Phase 6A–6B

## A. Ringkasan

Pemindaian sliding window kembali menjadi jalur utama untuk foto unggahan dan cuplikan kamera. ResNet18 dan EfficientNet-B0 yang aktif tetap digunakan. Panduan kalibrasi menentukan ukuran awal pemindaian seluruh foto. Backend menerapkan penyaringan dan NMS, lalu memberi ID sementara ke hasil yang memenuhi kebijakan simpan. Penyimpanan aktual menunggu tahap integrasi MySQL.

Dua foto dalam kumpulan uji masih menghasilkan nol kandidat karena gerbang logit atau OOD. Satu foto menghasilkan kandidat sah dan kontrol polos tetap kosong. Identitas salinan checkpoint berakhiran `_augmented`, afiliasi centroid dengan checkpoint tertentu, dan kualitas deteksi pada dataset berlabel masih memerlukan pembuktian. Status gabungan **PARTIAL**, menunggu tinjauan pemilik.

## B. Baseline dari arsip

Arsip lokal `../PROJECTKT.zip` berukuran 218.973.257 byte, sama dengan ukuran artefak awal bernama `PROJECTKT.zip`. SHA-256 arsip lokal adalah `48abb616f2a0f9f258f8a97abf6be21d38853316c00dfec2d0f71f97d4210931`. Revisi Git awal `6bdabe9012cac108f9d90a029a91a9db90fccafa` sudah memiliki perubahan Phase 0–5H di working tree. Implementasi dilakukan di atas perubahan itu. Dua salinan sumber backend sebelum perubahan disimpan untuk menjalankan benchmark yang dapat diulang.

Arsip berisi `backend/main.py`, notebook pelatihan, serta `src/pages.jsx` dan `src/lib/api.js`. Arsip tersebut tidak memuat checkpoint maturity atau centroid proyek. Backend asli memakai sumber checkpoint dari konfigurasi Google Drive dan mengandalkan dua model dengan head tiga kelas. Endpoint ringkasan, daftar kamera, dan WebSocket awal memiliki respons demo. Frontend awal menampilkan toast simpan lokal. Schema MySQL dan service database saat ini berasal dari perubahan setelah arsip tersebut.

## C. Matriks lingkup

| Komponen | Bukti arsip asli | Sebelum perubahan | Alasan dan klasifikasi | Hasil Phase 6A–6B |
| --- | --- | --- | --- | --- |
| Upload dan kamera | `src/pages.jsx::Deteksi` | Foto masuk klasifikasi ROI utama | Mengembalikan pemindaian kandidat · FUNCTIONAL_REGRESSION | Konfirmasi panduan atau pakai ukuran bawaan. Keduanya memanggil `detect_frame` |
| Kalibrasi | `src/pages.jsx::Deteksi`, `Monitor` | Drag, sisi dan sudut sudah tersedia. Pada foto, koordinat memotong area untuk klasifikasi | Pertahankan kontrol spasial · APPROVED_USABILITY_IMPROVEMENT | Backend membaca XYWH untuk menentukan ukuran kandidat dan tetap memindai seluruh frame |
| Dua model | `backend/main.py::load_ensemble_models` | Checkpoint lokal, strict, tiga kelas | Pertahankan arti keluaran · ORIGINAL_FEATURE | Checkpoint dan class order tetap. Readiness diuji dengan forward nyata |
| Preprocessing | `backend/main.py::transform` memakai 224 px. Notebook memakai 505 px untuk validasi | Kedua model memakai 505 px | Ikuti transform evaluasi notebook · APPROVED_BUG_FIX | 505 px bilinear PIL, RGB, normalisasi ImageNet. 224 px diuji sebagai diagnostik |
| Sliding window dan NMS | `backend/main.py::run_sliding_window_detection`, `apply_nms` | Dua skala, edge snapping, dipakai di jalur lanjutan | Pertahankan kandidat multipel · ORIGINAL_FEATURE | Pemindaian utama dan monitor. Edge snapping, batas beban, NMS agnostik kelas tetap |
| Background, confidence, logit, agreement | `is_not_just_background` dan confidence 0,70. Dua gerbang lain belum ada | Confidence 0,75, logit 2,5, agreement wajib | Pertahankan kebijakan aktif selama bukti kualitas terbatas · REQUIRES_OWNER_REVIEW | Threshold tetap. Evaluasi batch dan funnel direkam |
| OOD | Arsip awal tidak berisi pemuat centroid | Fitur L2 dan kosinus dua model ada. Gagal membaca salah satu file dapat menonaktifkan OOD | Hilangkan kegagalan diam-diam · APPROVED_BUG_FIX | Kedua centroid diperlukan untuk readiness sliding window |
| Model tambahan | Arsip memakai ResNet18 dan EfficientNet-B0 | Verifier terpisah menentukan status hasil dan simpan | Kembalikan batas arsitektur · UNNECESSARY_SCOPE_EXPANSION | Dependensi dan kontrak verifier dilepas |
| Kotak dan hitungan | `run_sliding_window_detection` mengirim piksel, persentase, dan jumlah per kelas | ROI tidak menyediakan enumerasi kandidat | Hasil foto perlu membawa kandidat · FUNCTIONAL_REGRESSION | UI memakai kotak pasca-NMS dan jumlah kelas dari server |
| Validitas dan simpan | `src/pages.jsx::Deteksi` menyimulasikan simpan. `save_snapshot` mengembalikan analisis | Simpan selalu ditolak karena verifier | Kelayakan server dan guard simpan · APPROVED_BUG_FIX | Token acak TTL 15 menit untuk hasil sah. Tidak ada penulisan ke database pada tahap ini |
| Monitor dan snapshot | `src/pages.jsx::Monitor` dan `backend/main.py::save_snapshot` | Webcam, overlay, unduh foto, panggilan backend tersedia | Pertahankan jalur media · ORIGINAL_FEATURE | Satu analisis frame aktif per loop. Snapshot memakai engine dan skala kamera yang dipilih |
| CCTV dan inventory | `get_cctv_cameras`, `generate_annotated_stream`, `websocket_cctv` memberi data demo | Inventaris membaca MySQL. Rute MJPEG/WS masih tersedia | Pertahankan API yang tersedia · REQUIRES_OWNER_REVIEW | Rute dipertahankan. Kamera dan telemetry nyata belum diverifikasi |
| Dashboard, Kebun, Analisis, Riwayat | `src/pages.jsx` dan `src/data.js` memakai data demo | Phase 5H memakai API dan status kosong atau offline | Pertahankan tampilan diterima · VISUAL_INTEGRATION | Navigasi, komposisi, dan service baca tetap tersedia. MySQL belum diuji |
| Header, footer dan Pengaturan | `src/App.jsx` dan `src/pages.jsx` | Shell dan aset Kaora-App | Pertahankan identitas visual · VISUAL_INTEGRATION | Teks readiness mengikuti model, OOD dan database. CSS dan aset tidak diedit |
| Database | Tidak ada schema atau service MySQL di ZIP awal | `database.py`, `schema.sql`, dan seed otomatis saat startup | Batasi pemeriksaan pada konfigurasi dan koneksi · APPROVED_BUG_FIX | Startup memakai probe koneksi read-only. Schema, migrasi, dan data tetap |

## D–E. Koreksi arsitektur dan dependensi

`backend/cocoa_verifier.py` dan `backend/verifier_checkpoint_manifest.json` dipensiunkan. `backend/main.py` melepas import, inisialisasi, endpoint status verifier, dan field yang sebelumnya mengunci hasil. `AppHeader`, `Topbar`, `Footer`, Deteksi, Pengaturan, dan uji backend memakai status baru. Artefak Phase 5H dan selector CSS referensi tetap menjadi dokumentasi historis. Phase 4D dibatalkan sesuai lingkup pemilik.

## F. Integritas model

| Model aktif | File dan ukuran | SHA-256 | Head |
| --- | --- | --- | --- |
| ResNet18 | `backend/models/best_resnet18_cocoa.pth` · 134.272.665 B | `8ec9c1a3d708517c8f01adc51ccaaee5051049fc2de1ed4dfe542b6e962ba1ff` | `fc`, 512 → 3 |
| EfficientNet-B0 | `backend/models/best_efficientnet_b0_cocoa.pth` · 48.634.073 B | `887d148de5119679eecd8ec5f8e50c0ad57d652229799f73a2ccc27db36e517f` | `classifier[1]`, 1280 → 3 |

Kedua file memakai kontainer ZIP PyTorch dengan `data.pkl`, `byteorder` dan `version`. File dimuat dengan `weights_only=True` dan `load_state_dict(strict=True)`, lalu lulus probe bentuk dan keluaran terhingga. SHA-256 sebelum dan sesudah identik. Notebook `backend/Copy_of_cocoa_revisi_oversampling_effnet.ipynb` melatih ResNet18 dan EfficientNet-B0 dengan `ImageFolder`. Keduanya memakai kelas `Immature`, `Mature`, `Overmature`. ResNet18 memakai `test_loader`. EfficientNet-B0 menguji `test_loader` yang sama. Validasi melakukan resize bilinear ke 505×505 tanpa mempertahankan aspek rasio, mengubah RGB ke tensor float CHW dalam rentang awal [0,1], lalu menormalisasi mean 0,485/0,456/0,406 dan std 0,229/0,224/0,225.

Salinan `_augmented` yang pernah dilampirkan masing-masing berukuran 134.275.923 dan 48.644.554 byte. Ukuran berbeda menunjukkan berkasnya berbeda. Kesetaraan tensor antarversi belum terverifikasi. Akses artefak pembanding gagal pada resolusi DNS. Pengukuran memakai dua file PROJECTKT aktif yang berhasil dimuat dan dipertahankan tanpa perubahan byte.

## G. Urutan pemrosesan

**Arsip asli** membaca RGB, membuat jendela persegi satu skala, membuang crop berlatar polos, mengubah crop ke 224×224, menjalankan kedua model dalam batch, merata-ratakan softmax, memakai confidence minimal 0,70, menjalankan NMS IoU 0,35, lalu menghitung kotak dan kelas.

**Phase 6A–6B** membaca RGB dengan orientasi EXIF, memvalidasi gambar dan kalibrasi, membentuk dua skala 1× dan 1,35× dengan tepi dirapatkan, menyaring tekstur grayscale, melakukan transform 505×505, menjalankan dua model dalam batch terbatas, menyaring logit → kesepakatan → confidence → kosinus dua centroid, lalu NMS → persentase kotak → jumlah per kelas. Threshold dipakai satu kali untuk setiap kandidat.

## H. Investigasi nol kandidat

Tiga foto berbeda berukuran asli 505×505 diperkecil ke 500×500 untuk perbandingan terkontrol. Konfigurasi bersama memakai crop 190 dan stride yang diminta 130. Skala 190 memakai stride efektif 95 dan skala 256 memakai 128. SHA-256, threshold, kotak, dan seluruh funnel tersimpan dalam [benchmark-before.json](benchmark-before.json) dan [benchmark-after.json](benchmark-after.json).

| Foto | Arsip final | Phase 5 latar lolos → logit → sepakat → confidence → OOD | Phase 5 final | Phase 6 final |
| --- | ---: | --- | ---: | ---: |
| 12a6cb0c | 4 | 34 → 0 → 0 → 0 → 0 | 0 | 0 |
| 551c8f7f | 16 | 34 → 24 → 23 → 23 → 2 | 1 | 1 |
| b1c23b44 | 9 | 34 → 4 → 4 → 4 → 0 | 0 | 0 |
| Kontrol polos | 0 | 0 → 0 → 0 → 0 → 0 | 0 | 0 |

Pada 12a6cb0c, logit menghentikan semua jendela. Pada b1c23b44, cosine EfficientNet-B0 untuk jendela yang mencapai OOD berkisar −0,018 sampai 0,101 dan ResNet18 0,625–0,647. Keduanya di bawah batas saat ini. NMS baru menerima kandidat pada foto 551c8f7f. Kandidat terakhir di foto ini berkelas `Immature`, probabilitas ensemble 99,86%, kotak piksel `(244,0,256,256)`. Keluaran tes ini adalah prediksi model, dengan pembulatan per kelas sehingga persentase dapat berbeda sedikit dari 100%.

[Uji diagnostik](benchmark-probes.json) menunjukkan bahwa 224×224 dengan gerbang yang sama tetap memberi 0/1/0. Melepas gerbang logit saja memberi 0/1/0. Melepas hanya gerbang kosinus memberi 0/5/2. Melepas keduanya dalam uji baseline memberi 3/5/5. Uji ini mengisolasi pengaruh tahap penyaringan tanpa mengubah konfigurasi produksi.

Pada komposit lanskap 1140×500 yang disusun dari dua salinan foto asli 551c8f7f, model menjalankan 79 jendela dan menghasilkan empat kandidat pra-NMS. Dua kandidat bertahan dengan kotak `(884,0,256,256)` dan `(256,0,256,256)`, keduanya `Immature` dengan probabilitas 99,86% dan 99,84%. Potongan potret 350×500 menghasilkan satu kandidat. Komposit menguji kemampuan memisahkan kandidat, dengan evaluasi unik buah pada foto lapangan masih terbatas.

Koreksi software mencakup cakupan tepi, langkah yang valid pada gambar sempit, pemisahan ambang kedua model, penolakan centroid tak valid, dan pemetaan hasil batch ke jendela. Jalur utama berhenti mengalihkan pemindaian ke klasifikasi ROI. Kasus historis 25 jendela belum dapat direproduksi persis karena identitas gambar dan konfigurasi lengkapnya tidak diketahui. Dua nol yang terukur masih perlu evaluasi kualitas dan provenance filter.

## I. Centroid dan OOD

File `resnet18_centroids.npy` berisi tiga vektor 512 dimensi dan SHA-256 `1608ec9b439823c523003afe6bd60a1e646dc7eb88f71f00b8f09cfa0fded414`. File `efficientnet_b0_centroids.npy` berisi tiga vektor 1280 dimensi dan SHA-256 `6e89baae5e24d42d0c39cfc68dd622c2519cf30d5b444d089968181902a8be3e`. Pemuatan memeriksa hash objek legacy, membatasi tipe rekonstruksi, memeriksa bentuk dan nilai, lalu menormalisasi tiap baris ke norma L2 1.

ResNet18 mengekstrak vektor setelah `avgpool` dan sebelum `fc`. EfficientNet-B0 mengekstrak setelah `features` dan `avgpool`, sebelum `classifier`. Kosinus dihitung dari dot product vektor unit, dengan nilai maksimum dari ketiga centroid masing-masing model. Jangkauan teoritis [−1,1]. Dimensi, label, normalisasi dan perhitungannya kompatibel secara struktural. Notebook awal tidak mendokumentasikan pembuatan centroid atau menyematkan hash checkpoint penghasilnya. Pergeseran distribusi fitur tetap hipotesis, terutama pada EfficientNet-B0. Berkas centroid tetap dipakai dengan batas 0,65 dan 0,25.

## J. Benchmark dan optimasi

Pengukuran pada CPU Intel Family 6 Model 186, Windows build 26200, PyTorch 2.14.1+cpu, dua thread. Tiap metode mendapat satu warm-up per foto. Perbandingan Phase 5 dan Phase 6 memakai empat run per foto, bobot, resolusi input model, threshold, dan jendela yang sama. Arsip memakai dua run dan dicatat terpisah karena 224×224, satu skala, dan kebijakan filter berbeda.

| Foto | Phase 5 median / mean | Phase 6 median / mean | Penurunan median |
| --- | ---: | ---: | ---: |
| 12a6cb0c | 11.205,5 / 11.326,0 ms | 11.153,0 / 11.156,6 ms | 0,47% |
| 551c8f7f | 11.601,4 / 11.616,6 ms | 11.243,1 / 11.178,1 ms | 3,09% |
| b1c23b44 | 11.200,1 / 11.278,0 ms | 11.007,0 / 10.978,2 ms | 1,72% |
| Kontrol polos | 4,3 / 4,6 ms | 2,6 / 2,7 ms | sekitar 40% |

Untuk 34 crop, konfigurasi lama memanggil masing-masing model 3 kali dengan batch 16. Konfigurasi CPU baru memanggil masing-masing model 9 kali dengan batch 4. Buffer tensor crop yang disimpan turun dari sekitar 99,2 MiB untuk 34 tensor menjadi sekitar 11,7 MiB untuk empat tensor. Angka ini berasal dari jumlah tensor float32 3×505×505 dan mencakup buffer crop. Peak RSS adalah metrik terpisah yang belum diukur. Pemrosesan model tetap mendominasi sekitar 10,9–11,2 detik pada diagnosis dengan 34 crop. Rincian waktu, warm-up, dan seluruh pengulangan ada di JSON. Empat run tidak memadai untuk klaim p95 stabil.

Hasil sebelum dan sesudah identik pada empat input untuk kotak, label, probabilitas terpublikasi, serta hitungan. Batch 1 dan batch 4 juga menghasilkan kotak dan hitungan identik. Selisih absolut maksimum probabilitas per jendela pada kedua model dan ensemble adalah 5,96 × 10⁻⁷. Pada profil 13 jendela dengan masing-masing tiga run, median batch 1/4/8/16 berturut-turut adalah 4.666,86 / 4.334,89 / 4.299,98 / 4.438,57 ms. Batch 4 dipertahankan untuk CPU karena selisih terhadap batch 8 sekitar 0,8% dan buffer crop hanya separuhnya. Pipeline menahan paling banyak satu batch crop, memakai satu konversi grayscale, satu pemindahan matriks skor per batch, alokasi diagnostik sesuai permintaan, dan inferensi tanpa gradien.

## K. Konfigurasi otomatis

| Pengaturan | Arsip | Phase 5 | Phase 6A–6B dan validasi |
| --- | --- | --- | --- |
| Resolusi dan warna | 224×224 RGB | 505×505 RGB | 505×505 sesuai notebook |
| Crop | 280 px | 280 px | 280 px bawaan. Panduan memakai akar dari lebar × tinggi piksel, dibatasi 80–1600. Foto yang lebih kecil memakai sisi pendek |
| Stride | 140 px | 96 px atau 35% dari frontend | 35% dari crop dengan minimal bawaan 25 px. Tiap skala memakai batas setengah sisi dengan minimal satu piksel |
| Confidence / NMS IoU | 0,70 / 0,35 | 0,75 / 0,25 | 0,75 / 0,25. Rentang legacy 0,40–0,99 dan 0,10–0,80 |
| Logit dan agreement | Belum ada | 2,5 dan wajib sepakat | 2,5 dan wajib sepakat. Rentang logit legacy 0–10 |
| Kosinus | Belum ada | 0,65 ResNet18 dan 0,25 EfficientNet-B0 bawaan | Nilai sama, masing-masing independen. Override teknis tidak mendapat token simpan |
| Batch | 16 | 16 | CPU 4 dan CUDA 8. Profil yang diukur hanya CPU |
| Ensemble | Rata-rata softmax | Rata-rata softmax | Bobot 0,5 per model tetap |
| Batas input | Tidak dicatat | Tidak dicatat | JPG/PNG/WebP, 16 MiB, 16 MP, 2.048 jendela. Permintaan berlebih menerima 413 |

Mode pengembang memakai `KAORA_DEVELOPER_DIAGNOSTICS=1` bersama `include_diagnostics=true`. Keluaran mencatat ambang efektif, probabilitas kedua model, kosinus, funnel, waktu dan status NMS. Halaman pengguna menyampaikan status hasil dan kesiapan tanpa menampilkan kontrol teknis.

## L–M. Kalibrasi dan integritas hasil

Konfirmasi ukuran mengirim XYWH ternormalisasi ke endpoint frame. Drag, sisi horizontal/vertikal, sudut, reset, batas, dan penggantian gambar dipertahankan. Panduan merepresentasikan ukuran referensi. Kotak hasil berasal dari pemindaian dan NMS. Klasifikasi satu ROI tetap tersedia untuk klien kompatibilitas sebagai hasil area pilihan pengguna.

State hasil membedakan `ACCEPTED_DETECTIONS`, `NO_CANDIDATES`, serta `MATURITY_CLASSIFIED` atau `UNCERTAIN_MATURITY` pada endpoint ROI. Gambar rusak menghasilkan 400, kalibrasi tidak sah 422, dan pipeline belum siap 503. `save_eligible` berarti hasil server memenuhi kebijakan kandidat, sedangkan `persistence_available` menunjukkan apakah penulisan diaktifkan.

`POST /api/v1/results/save` hanya menerima `result_id`. Server menyimpan snapshot hasil dalam cache proses terbatas 128 entri selama 15 menit. ID tidak dikenal atau kedaluwarsa mendapat 404. Payload dengan klaim atau data tambahan mendapat 422. Hasil sah mendapat 503 saat database tidak siap atau 409 selama penyimpanan masih ditangguhkan. Preview monitor dan hasil tanpa kandidat tidak memperoleh token. Token bersifat sementara dan terikat pada proses penerbit selama penyimpanan produksi belum terintegrasi.

## N. Preservasi frontend

Playwright menjalankan delapan rute pada 1440, 390 dan 320 px, memeriksa lebar footer, unggahan, drag dan resize, koordinat multipart, pengiriman ganda, hasil kosong, tombol simpan serta kegagalan backend. Chromium menggunakan build Vite dengan intersepsi jaringan dan fixture API. [Pratinjau deteksi](deteksi-desktop.jpg) menggunakan data uji UI. CSS, logo, navigasi, footer dan rancangan Kaora-App diteruskan.

## O. Diagnosis MySQL

`backend/database.py::get_db_config` dan `backend/.env.example` menunjukkan konfigurasi bawaan `127.0.0.1:3306`, schema `cocoa_monitor`, driver PyMySQL. Tidak ditemukan file `.env` root atau backend di workspace. Biner lokal `mysqld.exe` berasal dari Laragon MySQL 8.0.30. `my.ini` Laragon memakai port 3306 pada bagian klien dan server. Sesi ini tidak menemukan listener 3306/3307 pada output netstat. Service Control Manager tidak dapat dibaca dari sesi eksekusi. Probe PyMySQL mengembalikan `OperationalError`. Pemilik sudah mengonfirmasi `TcpTestSucceeded: False` pada PowerShell di perangkat.

Pemeriksaan PowerShell oleh pemilik dapat memakai perintah ini untuk menguji status proses dan listener sesudah membuka Laragon dan menjalankan MySQL dari panelnya.

```powershell
Get-Process mysqld,mariadbd -ErrorAction SilentlyContinue
Get-NetTCPConnection -State Listen -LocalPort 3306 -ErrorAction SilentlyContinue
Test-NetConnection -ComputerName 127.0.0.1 -Port 3306
```

Jika proses belum muncul sesudah tindakan di panel, periksa log MySQL Laragon dan cocokkan port aktif dengan `DB_PORT`. Pengujian tahap ini hanya melakukan diagnosis dan probe koneksi read-only. Hasil ping TCP belum menetapkan penyebab berhentinya server atau status schema.

## P. Berkas yang berubah

| Berkas | Perubahan |
| --- | --- |
| `backend/main.py` | Runtime dua model, konfigurasi, pemindaian, ROI, readiness, snapshot, dan guard hasil |
| `backend/sliding_window.py` | Geometri dan inferensi batch terbatas |
| `backend/centroid_io.py` | Validasi pemuatan centroid |
| `backend/detection_integrity.py` | Skema request simpan dan cache token |
| `backend/database.py` | Probe konfigurasi dan akses read-only |
| `backend/test_api.py`, `backend/test_phase6.py` | Pemeriksaan regresi tanpa integrasi MySQL secara default |
| `backend/readme.md` | Kontrak API dan konfigurasi perangkat lunak |
| `backend/requirements.txt` | Deklarasi Pydantic 2 untuk skema request simpan |
| `README.md`, `run_server.bat` | Gambaran aplikasi, tautan laporan dan startup dengan checkpoint lokal |
| `backend/cocoa_verifier.py`, `backend/verifier_checkpoint_manifest.json` | Dipensiunkan dari proyek aktif |
| `src/lib/api.js` | Multipart kalibrasi, preview frame, snapshot dan payload token |
| `src/pages/Deteksi/DeteksiPage.jsx`, `CaptureStage.jsx`, `CalibrationStage.jsx`, `ProcessingStage.jsx`, `ResultStage.jsx` | Jalur utama, kalibrasi, status hasil dan guard simpan |
| `src/pages/Monitor/MonitorPage.jsx`, `CameraCalibrationModal.jsx`, `TelemetrySidebar.jsx` | Kalibrasi spasial dan pengiriman frame yang dibatasi |
| `src/components/layout/AppHeader.jsx`, `Topbar.jsx`, `Footer.jsx`, `src/pages/Pengaturan/PengaturanPage.jsx` | Teks kesiapan runtime |
| `artifacts/phase6/` | Audit, snapshot sumber benchmark, JSON pengukuran, skrip uji, dan bukti UI |

## Q. Uji dan cara mengulang

```powershell
$env:OMP_NUM_THREADS = '2'
$env:MKL_NUM_THREADS = '2'
.\.venv\Scripts\python.exe -m py_compile backend/main.py backend/database.py backend/sliding_window.py backend/centroid_io.py backend/detection_integrity.py backend/test_api.py backend/test_phase6.py
.\.venv\Scripts\python.exe -m unittest backend.test_phase6 -v
.\.venv\Scripts\python.exe backend/test_api.py
npm run build
# Isi KAORA_CHROMIUM dengan executable Chromium lokal bila Playwright membutuhkannya.
node artifacts/phase6/verify-ui.mjs
.\.venv\Scripts\python.exe artifacts/phase6/benchmark.py before
.\.venv\Scripts\python.exe artifacts/phase6/benchmark.py after
.\.venv\Scripts\python.exe artifacts/phase6/benchmark.py probes
```

- Backend menjalankan sembilan uji unit dan regresi dengan nol kegagalan, termasuk handler deteksi dan snapshot dengan gambar asli dan dua checkpoint. Kasus lain mencakup input rusak, OOD, NMS, batas geometri, dan request hasil palsu. Gerbang individu memakai tensor fixture untuk menyasar batas. Skrip regresi lama mencetak sembilan pemeriksaan lulus dan satu skip untuk integrasi MySQL.
- Browser menjalankan empat kelompok uji lulus melalui fixture API dengan model asli diuji terpisah di Python. Lihat [backend-tests.txt](backend-tests.txt), [legacy-tests.txt](legacy-tests.txt), [browser.json](browser.json) dan [frontend-build.txt](frontend-build.txt).
- Pengujian schema, penyimpanan, analitik, dan CCTV aktual tidak termasuk tahap ini.

## R–S. Batas dan persiapan tahap berikutnya

Untuk mengevaluasi false positive dan false negative, diperlukan foto berlabel yang mewakili tiga kelas, beberapa buah dalam satu frame, dan latar non-kakao beragam. Provenance centroid perlu mengaitkan artefak dengan bobot dan metode ekstraksi yang tepat. CUDA dan kamera fisik perlu uji pada perangkat yang menyediakannya. Phase 6C memerlukan TCP MySQL, kredensial dan schema yang sah, lalu uji simpan dan baca hasil aktual, pengendalian replay antarproses, Dashboard, Analisis, Riwayat, dan CCTV. Otorisasinya menunggu tinjauan pemilik.

| Pemeriksaan | Status |
| --- | --- |
| Audit PROJECTKT asli | PASS |
| Preservasi fungsi asli | PARTIAL, jalur webcam dan analitik live menunggu perangkat/database |
| Koreksi lingkup dan pelepasan model tambahan | PASS |
| Integritas model yang aktif | VERIFIED |
| Identitas file dibandingkan checkpoint unggahan | PARTIAL |
| Preprocessing | VERIFIED terhadap notebook, evaluasi lapangan LIMITED |
| Centroid | PARTIAL, kompatibilitas struktur VERIFIED dan provenance belum dibuktikan |
| Pipeline asli dan pemindaian utama | PASS |
| Koreksi nol kandidat | PARTIAL |
| Optimasi | MEASURED |
| Konsistensi keluaran | VERIFIED pada sampel dan konfigurasi yang dicatat |
| Kandidat multi-buah | PARTIAL, akurasi pada foto lapangan berlabel belum diukur |
| Konfigurasi dan kalibrasi | PASS |
| Kelayakan simpan | READY_FOR_INTEGRATION |
| Penolakan hasil palsu | VERIFIED |
| Preservasi frontend dan build | VERIFIED pada skenario browser, build PASS |
| Regresi software | PASS untuk lingkup uji yang dijalankan |
| MySQL aktual | BLOCKED |
| Evaluasi independen model | LIMITED |
| Milestone gabungan | PARTIAL |
| Otorisasi Phase 6C | PENDING_OWNER_REVIEW |
