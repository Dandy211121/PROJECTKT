# KAORA · Penutupan evaluasi kebijakan deteksi Phase 6A–6B

**Rekomendasi produksi** · Pertahankan kebijakan ketat C untuk sementara. B adalah kandidat utama untuk evaluasi berlabel karena paling dekat dengan PROJECTKT asli, menjalankan koreksi software yang sudah diterima, dan memakai lebih sedikit pemanggilan model pada foto uji. Validasi kualitas masih **PARTIAL**. Evaluasi ini memberi bukti bahwa filter tambahan menekan jumlah kandidat, tetapi belum menetapkan apakah peningkatan kelonggaran memperbaiki ketepatan deteksi.

## A. Implementasi yang dipertahankan

Arsitektur ResNet18 dan EfficientNet-B0, byte checkpoint aktif, pemuatan aman, pemindaian utama sliding window, pengaturan otomatis, kalibrasi spasial, buffer crop terbatas, ID hasil dari server, penolakan payload palsu, dan tampilan Kaora-App dipertahankan. Aktivitas penutupan terbatas pada alat evaluasi dan artefak audit. Kebijakan eksperimen tidak tersedia di endpoint atau UI.

## B. Kebijakan asli dan kebijakan sekarang

| Kebijakan | Input, pemindaian, dan batch | Seleksi |
| --- | --- | --- |
| **A** · arsip asli | Fungsi ekstrak langsung dari `original.py.snapshot`. Input 224×224, crop 280 px, stride awal 140 px, satu skala, batch 16, grid asli | Background grayscale, rata-rata softmax, confidence 0,70, NMS IoU 0,35 |
| **B** · asli dengan koreksi | Checkpoint yang sama, input 505×505 sesuai transform validasi notebook, satu skala, batas/tepi frame diperbaiki, batch 4 di CPU. Crop awal 280 px dan stride otomatis dibatasi setengah sisi | Background dan rata-rata softmax yang sama. Confidence 0,70, NMS 0,35. Keluaran model harus terhingga |
| **C** · produksi saat ini | Pemanggilan fungsi backend dengan bawaan aslinya, 505×505, crop awal 280 px, stride sekitar 35%, dua skala 1×/1,35×, batch CPU 4 | Background, logit 2,5 di kedua model, kesepakatan kelas, confidence 0,75, cosine ResNet18 ≥0,65 dan EfficientNet-B0 ≥0,25, NMS 0,25 |
| **D** · ablation | Putar ulang seluruh skor per jendela C sebelum filter. Tiap baris eksperimen mengubah satu faktor, ditambah uji interaksi dua centroid | Logit, agreement, masing-masing OOD, confidence 0,70, NMS 0,35, dan skala tunggal dievaluasi terpisah |

A memakai pemuatan checkpoint aktif yang aman dan normalisasi orientasi foto bersama dengan kebijakan lain. Arsip awal tidak menyertakan checkpoint. Jadi reproduksi A berlaku untuk algoritma dan parameter arsip dengan bobot lokal aktif yang sama, terlepas dari identitas bobot historis yang belum terbukti. D memakai hasil forward C untuk perbandingan terkendali dan tidak menghasilkan pengukuran waktu model baru.

## C. Identitas checkpoint dan provenance centroid

| Checkpoint aktif | Ukuran dan state dict | SHA-256 |
| --- | --- | --- |
| ResNet18 | 134.272.665 byte, 122 kunci, `model_state_dict`, metadata epoch 9 | `8ec9c1a3d708517c8f01adc51ccaaee5051049fc2de1ed4dfe542b6e962ba1ff` |
| EfficientNet-B0 | 48.634.073 byte, 360 kunci, `model_state_dict`, metadata epoch 19 | `887d148de5119679eecd8ec5f8e50c0ad57d652229799f73a2ccc27db36e517f` |

Hash aktif cocok dengan bukti Phase 6A–6B sebelumnya dan respons live `GET /api/v1/models/status`. Kedua arsitektur lulus pemuatan state dict yang ketat dan forward pass. Salinan lampiran berakhiran `_augmented.pth` tercatat berukuran 134.275.923 dan 48.644.554 byte. Pengambilan salinan persis keduanya gagal pada DNS. Kesetaraan kunci, bentuk, dtype dan isi tensor terhadap salinan tersebut **belum dapat ditentukan**. Ukuran berbeda hanya menetapkan bahwa serialisasi lengkapnya berbeda. [Bukti checkpoint aktif](closure-checkpoints.json)

Centroid 512 dan 1280 dimensi historis masuk di commit `d44b01a`. Sumber kedua notebook yang tersedia tidak mencatat pembentukan centroid atau hash checkpoint pembentuknya. Format, dimensi, dan readiness terbukti. Keterikatan centroid pada bobot dan distribusi crop tertentu tetap belum terbukti. Artefak aktif tetap dipakai tanpa penggantian.

## D. Data evaluasi dan batas ground truth

Tiga foto unik dari unggahan pengembangan Kaora-App digunakan setelah deduplikasi SHA-256. Dua memperlihatkan masing-masing satu buah yang jelas secara visual, dan satu memperlihatkan beberapa buah di pohon dengan dahan, dedaunan, dan sebagian buah terpotong. Setiap foto sumber 505×505 dievaluasi pada 500×500. Uji tambahan mencakup komposit lanskap 1140×500, potongan potret 300×500, kontrol polos, dan kontrol sintetis bertekstur. Komposit serta potongan menggunakan kembali salah satu foto pengembangan.

Tidak ditemukan anotasi maturity dan bounding box terverifikasi untuk ketiga unggahan atau dataset uji independen yang dapat dijalankan. Persegi panduan visual yang ditandai pada tiga foto hanya membantu meninjau lokasi dan potensi duplikasi. Satu kotak hasil dapat menutupi beberapa tanda sekaligus. Hasil berikut tidak digunakan untuk menyatakan akurasi klasifikasi, precision, recall, F1, jumlah buah aktual atau generalisasi ke kebun lain. [Tinjauan visual A/B/C](closure-visual-guides.jpg) · [Koordinat dan cakupan panduan](closure-visual-guides.json)

## E. Hasil deteksi komparatif

Angka di setiap sel adalah kandidat pra-NMS → kandidat akhir.

| Input | A | B | C |
| --- | ---: | ---: | ---: |
| 12a6cb0c · satu buah | 2 → 2 | 3 → 2 | 0 → 0 |
| 551c8f7f · buah di pohon | 4 → 4 | 9 → 5 | 3 → 1 |
| b1c23b44 · satu buah | 2 → 2 | 6 → 3 | 0 → 0 |
| Kontrol polos | 0 → 0 | 0 → 0 | 0 → 0 |
| Komposit lanskap | 12 → 12 | 18 → 11 | 8 → 3 |
| Potongan potret | 2 → 2 | 6 → 2 | 2 → 1 |
| Kontrol sintetis bertekstur | 0 → 0 | 0 → 0 | 0 → 0 |

Pada 12a6cb0c, A memberi dua kandidat `Immature` dan B memberi dua `Overmature` untuk foto dengan satu buah yang jelas. Pada b1c23b44, A memberi dua dan B tiga kandidat `Overmature`. Kedua kebijakan dapat memakai lebih dari satu kotak di sekitar buah yang sama, dan pada kedua foto tersebut kotak B dengan cakupan terbaik hanya menutupi sekitar 55% dan 52% dari masing-masing persegi panduan visual. Pada foto pohon, satu kotak C mencakup dua tanda visual sekaligus dan melewatkan tanda paling kiri. Perbedaan ini menunjukkan masalah pemisahan dan cakupan kandidat, meski semua kebijakan menolak dua kontrol yang ada. [Kotak, kelas, probabilitas dan skor per jendela](closure-evaluation.json)

## F. Geometri kalibrasi

Kalibrasi C memakai sisi dasar `round(sqrt(w × h))` dan skala kedua `floor(1,35 × sisi)` jika muat di frame. Koordinat `x,y` memvalidasi posisi panduan. Grid pemindaian tidak dipusatkan pada panduan tersebut. Bahkan dengan penjajaran ideal, skala kedua umumnya tidak cukup untuk menutup sisi panjang jika rasio sisi panjang terhadap sisi pendek lebih dari 1,82. Batas frame, clamp ukuran dan pembulatan piksel juga memengaruhi hasil.

| Contoh panduan | Skala C, cakupan terbaik | Sisi panjang sebagai pembanding geometri |
| --- | --- | --- |
| Potret sintetis, 62×280 px | 132/178 px, 63,6%, 77 jendela | 280 px, 88,6%, 8 jendela |
| Lanskap sintetis, 270×75 px | 142/191 px, 70,7%, 77 jendela | 270 px, 92,6%, 8 jendela |
| Sangat ramping, 65×370 px dalam frame 260×640 | 155/209 px, 56,5% | Sisi dibatasi lebar frame menjadi 260 px, 70,3% |
| Kotak sintetis persegi, 180×180 px | 180/243 px, 100% | Sama |
| Buah jelas 12a6cb0c, panduan kira-kira 98×139 px | 117/157 px, 95,0%, nol jendela utuh | 139/187 px, 100%, satu jendela utuh |
| Buah jelas b1c23b44, panduan kira-kira 141×162 px | 152/205 px, 98,2%, nol jendela utuh | 163/220 px, 100%, dua jendela utuh |

Pada komposit, dua panduan ramping di posisi berbeda hanya mencapai sekitar 85% terbaik pada geometri C. Pada empat panduan kecil foto pohon, batas bawah 80 px membuat kedua aturan menghasilkan skala yang sama. Sisi panjang dapat menambah konteks latar sambil mengurangi jumlah jendela. Perbandingan tersebut menguji geometri saja. Keuntungan klasifikasi dan perubahan perilaku pemindaian perlu diuji sebelum memilih rumus baru atau menyelaraskan grid ke posisi panduan.

## G. Evaluasi filter tambahan

| Perubahan dari C | Foto pohon | Foto b1c23b44 | Komposit | Potongan potret |
| --- | ---: | ---: | ---: | ---: |
| C · kontrol | 1 | 0 | 3 | 1 |
| Lepas logit saja | 1 | 0 | 3 | 1 |
| Lepas agreement saja | 1 | 0 | 3 | 1 |
| Lepas centroid ResNet18 saja | 1 | 0 | 3 | 1 |
| Lepas centroid EfficientNet-B0 saja | 3 | 0 | 7 | 2 |
| Confidence 0,70 | 1 | 0 | 3 | 1 |
| IoU NMS 0,35 | 1 | 0 | 4 | 1 |
| Satu skala | 1 | 0 | 2 | 1 |
| Lepas kedua centroid · interaksi | 3 | 2 | 5 | 1 |

Foto 12a6cb0c dan kedua kontrol tetap nol pada semua variasi tabel. Foto 12a6cb0c memiliki median maksimum raw logit ResNet18 **4,033** dan EfficientNet-B0 **0,731**. Semua 25 jendela melewati 2,5 di ResNet18, sementara semua gagal di EfficientNet-B0. Pada b1c23b44, masing-masing 14 dan 5 dari 25 gagal ambang pada ResNet18 dan EfficientNet-B0, dengan median berbeda **2,244** dan **5,602**. Nilai raw logit bergantung pada skala dan offset keluaran model. Sampel ini tidak membuktikan satu ambang bersama cocok, dan nilai tersebut tidak dipakai sebagai confidence terkalibrasi.

Menghapus agreement secara terpisah tidak mengubah hitungan akhir pada tujuh masukan. Pada 12a6cb0c, argmax model berbeda pada 21 dari 25 jendela, tetapi semuanya juga ditahan oleh logit EfficientNet-B0. Filter awal menutupi efek agreement pada sampel ini. Centroid EfficientNet-B0 memiliki dampak tunggal paling besar pada jumlah kandidat. Di foto pohon, pelepasannya mengubah hasil dari 3 → 1 menjadi 10 → 3. Pada komposit, hasil berubah dari 8 → 3 menjadi 21 → 7. Menghapus kedua centroid memulihkan dua kandidat pada b1c23b44. Kandidat tambahan dapat mengubah urutan supresi NMS, sehingga jumlah akhir tidak harus naik monoton ketika lebih banyak jendela lolos.

## H. Kebijakan produksi yang direkomendasikan

Pertahankan **C sementara**, dengan **B sebagai pembanding utama** dan ablation EfficientNet-B0-only sebagai pembanding sekunder. B menawarkan kompromi yang lebih dekat ke arsip dengan jumlah panggilan model lebih rendah, tetapi pada foto satu buah membawa risiko duplikasi dan hasil kelas yang berbeda. C mengosongkan dua foto dengan buah yang tampak jelas. Belum ada bukti berlabel untuk memilih kekurangan mana yang lebih dapat diterima. Satu langkah persetujuan berbasis data diperlukan sebelum promosi kebijakan atau perubahan arti kalibrasi.

## I. Performa

Windows CPU, PyTorch 2.14.1+cpu, dua thread. Setiap kebijakan memperoleh satu warm-up dan tiga pengukuran sesudahnya per input yang sama. Waktu mencakup mesin deteksi, dengan decoding foto di luar timer. Format tabel adalah **median ms / jendela dinilai / panggilan per model**. Semua jendela foto dan pola bertekstur lolos gerbang background. Kontrol polos menghasilkan 2/6/8 jendela pada A/B/C dengan nol panggilan.

| Input | A | B | C |
| --- | ---: | ---: | ---: |
| 12a6cb0c | 445,7 / 4 / 1 | 4.215,1 / 9 / 3 | 8.642,7 / 25 / 7 |
| 551c8f7f | 257,8 / 4 / 1 | 3.089,0 / 9 / 3 | 8.365,2 / 25 / 7 |
| b1c23b44 | 267,1 / 4 / 1 | 2.995,0 / 9 / 3 | 8.311,8 / 25 / 7 |
| Kontrol polos | 0,8 / 0 / 0 | 1,4 / 0 / 0 | 1,9 / 0 / 0 |
| Komposit lanskap | 965,3 / 14 / 1 | 8.131,9 / 24 / 6 | 21.272,1 / 67 / 17 |
| Potongan potret | 145,5 / 2 / 1 | 2.060,8 / 6 / 2 | 2.705,2 / 8 / 2 |
| Kontrol bertekstur | 167,7 / 2 / 1 | 1.797,6 / 6 / 2 | 2.644,9 / 8 / 2 |

Perbedaan A/B/C mencakup resolusi dan geometri, jadi waktu ini adalah perbandingan kebijakan, bukan percepatan pada beban sepadan. Dalam ketujuh kasus, replay C cocok dengan kotak piksel, label dan confidence C tanpa diagnostik. Buffer crop float32 pada B/C sekitar 11,7 MiB untuk empat tensor RGB 505×505. Angka ini hasil perhitungan dan tidak mencakup stack, aktivasi model, atau memori proses. Tiga run tidak dipakai untuk klaim p95 atau real-time kamera.

## J. Regresi

Jalankan dari root PROJECTKT dalam lingkungan proyek. `verify-ui.mjs` menerima `KAORA_CHROMIUM` bila instalasi Playwright memerlukan path eksplisit.

```powershell
.\.venv\Scripts\python.exe artifacts/phase6/evaluate_policies.py
.\.venv\Scripts\python.exe artifacts/phase6/review_visual_guides.py
.\.venv\Scripts\python.exe -m unittest backend.test_phase6 -v
npm run build
$env:KAORA_BROWSER_OUTPUT = 'artifacts/phase6/closure-browser.json'
$env:KAORA_SCREENSHOT_OUTPUT = 'artifacts/phase6/closure-ui.jpg'
node artifacts/phase6/verify-ui.mjs
```

Sembilan uji backend lulus, termasuk inferensi memakai checkpoint aktif dan penjagaan ID hasil. Build produksi serta empat kelompok uji browser berbasis fixture juga lulus dengan nol kegagalan. [Regresi backend](closure-regression.txt) · [Build frontend](closure-build.txt) · [Regresi browser](closure-browser.json)

## K. Temuan MySQL baca-saja dan batas lanjutan

**Koneksi TCP, autentikasi dan keberadaan schema dikonfirmasi pemilik** pada Laragon di `127.0.0.1:3306`, menggunakan PyMySQL dan `cocoa_monitor`. Konfigurasi PROJECTKT sesuai. Dari browser pada perangkat itu, empat GET live berikut memberi hasil yang konsisten dengan laporan pemilik. Pemeriksaan shell agen ke MySQL sendiri mendapat `WinError 10013`. Panel phpMyAdmin memberi HTTP 403, sehingga akses metadata tabel langsung masih tertutup dari sesi ini.

| Endpoint yang dibaca | Hasil live |
| --- | --- |
| `/api/v1/models/status` | API dan database `ready`, error database `null`, dua model dan centroid siap |
| `/api/v1/analytics/summary` | 12 sesi, nol kandidat, rata-rata confidence `null`, 0 sampel confidence. Waktu respons 3 Desember 2026 pukul 07.03.58 WITA |
| `/api/v1/analytics/history?limit=20` | Sesi 5–16 seluruhnya `upload`, 0 pada tiap kelas dan kandidat, `camera_id=null`, waktu 2 Desember 2026 pukul 17.05.00–18.06.26 WITA |
| `/api/v1/cctv/cameras` | 5 entri. Empat kamera blok berstatus tersimpan `online`, perangkat browser `ready`, label perangkat terbaca benar sebagai **📷 Kamera HP / Webcam** |

**Rekonsiliasi pengecualian seeded: PASS.** Pemilik mencatat 16 sesi dan 10 detail. Empat sesi seeded memiliki jumlah agregat 51, 44, 37 dan 33, dengan total 165 (94 Mature, 53 Immature, 18 Overmature). `backend/seed.py` menulis agregat tersebut pada header, lalu sengaja hanya memasukkan contoh kotak 2, 3, 2 dan 3 untuk tiap sesi. Ini menjelaskan selisih 155 dan memberi dugaan kuat bahwa sesi 1–4 memiliki 2/3/2/3 detail. Pemetaan FK aktual masih memerlukan JOIN live. Keluaran summary dan history membuktikan sesi seeded dikecualikan. Status `upload` menyatakan kanal asal. Kode lama di `6bdabe9:backend/main.py` dapat menyimpan setiap hasil unggahan, termasuk hasil kosong. Waktu unggahan dan pola nol konsisten dengan jalur lama tersebut, sementara versi model, parameter dan identitas gambar tiap sesi belum dapat ditetapkan.

DDL repo mengharapkan empat PK `id`, relasi `cameras.block_id → garden_blocks.id` dan `analysis_sessions.camera_id → cameras.id` dengan `ON DELETE SET NULL`, serta `detections.session_id → analysis_sessions.id` dengan `ON DELETE CASCADE`. Ketiganya `ON UPDATE CASCADE`. Indeks pendukung mencakup blok kamera, waktu sesi, pasangan kamera/waktu, dan sesi detail. Keempat tabel terlihat pada audit pemilik. Kesetaraan definisi kolom, indeks, FK, engine, dan collation belum diverifikasi melalui metadata live. [Audit shell](closure-mysql-agent.json)

| Sinyal | Asal yang terverifikasi | Implikasi |
| --- | --- | --- |
| `health_index=100` saat nol buah | Nilai fallback di `get_analytics_summary_from_db` | Kesehatan kebun belum terukur |
| `estimated_harvest_kg=0` | Rumus 1,5 × kandidat Mature. Nol kandidat menghasilkan nol estimasi | Faktor berat tetap tanpa bukti penimbangan |
| 48 pohon | Penjumlahan `monitored_trees`; nilainya cocok dengan data konfigurasi seed 14/12/12/10 | API live membaca nilai itu, tetapi inventaris pohon aktual belum terverifikasi |
| Kamera `online` / `ready` | Status tersimpan. Semua `updated_at` sama dan cocok dengan pola seed | Perlu heartbeat/RTSP aktual untuk menyimpulkan perangkat terhubung |
| Teks kamera | Emoji asli tampil pada respons JSON browser | Gejala `??` belum terlihat pada bidang API yang diuji. Jika tetap muncul pada klien lain, bandingkan `HEX(name)` dan encoding terminal |

`save_analysis_session` memakai satu transaksi untuk header dan detail, namun header masih mengambil hitungan dari objek hasil yang diterimanya. Sebelum fase penyimpanan diaktifkan, kontrak perlu menurunkan jumlah per kelas dari detail hasil server, memastikan `total = jumlah detail = jumlah per kelas`, dan menguji rollback serta retry. Audit penutupan tidak mengubah data.

Audit langsung dapat dijalankan di PowerShell host Laragon dengan skrip yang membatasi pembacaan dalam transaksi read-only. Skrip mencocokkan definisi schema, pemilik detail, orphan, status kamera, dan query aplikasi tanpa mengeluarkan kredensial.

```powershell
.\.venv\Scripts\python.exe artifacts/phase6/audit_mysql_readonly.py
.\.venv\Scripts\python.exe artifacts/phase6/compare_checkpoints.py 'C:\folder\salinan-checkpoint'
```

## L. Rekomendasi penerimaan Phase 6A–6B

Terima pekerjaan implementasi yang sudah disetujui dan hasil evaluasi diagnostik. **Kualitas deteksi dan koreksi nol kandidat tetap PARTIAL.** Untuk keputusan produksi yang lebih kuat, diperlukan foto independen dari pohon, blok dan sesi pengambilan berbeda, dengan bounding box per buah, label tahap kematangan verifikatif untuk tiga kelas, panduan objek terpotong, buah kecil dan memanjang, banyak buah, serta foto latar alami non-kakao. Pisahkan data penetapan ambang dan data penerimaan berdasarkan sumber/foto induk. Pakai aturan pencocokan satu-ke-satu untuk membedakan false positive, false negative, duplikasi, salah kelas dan selisih hitungan.

## M. Kesiapan Phase 6C

**Koneksi aplikasi dan pembacaan API siap pada host pemilik.** Kelengkapan schema aktual, asal detail, serta rekonsiliasi write dan data yang cocok untuk metrik Dashboard masih perlu audit. Kelayakan hasil server tetap tersedia sebagai kontrak sementara. Aktivasi penyimpanan database dan keputusan kebijakan produksi menunggu tinjauan pemilik.
