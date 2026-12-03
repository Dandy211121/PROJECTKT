# Backend deteksi kematangan KAORA

FastAPI dan PyTorch menjalankan ResNet18 dan EfficientNet-B0 dengan tiga kelas kematangan. Kedua checkpoint lokal dimuat dengan validasi state dict ketat. Sliding window memerlukan centroid kedua model untuk penyaringan OOD.

## Alur API

| Endpoint | Fungsi |
| --- | --- |
| `GET /api/v1/models/status` | Status API, kedua model, centroid, pipeline, dan database |
| `POST /api/v1/detect/frame` | Unggah JPG, PNG, atau WebP. Empat field multipart `roi_x`, `roi_y`, `roi_width`, dan `roi_height` opsional untuk menentukan ukuran panduan pemindaian seluruh foto |
| `POST /predict-sliding-window-ensemble` | Alias kompatibilitas pemindaian |
| `POST /api/v1/detect/roi` | Klasifikasi satu area pilihan pengguna |
| `POST /api/v1/cctv/snapshot` | Pemindaian cuplikan kamera |
| `POST /api/v1/results/save` | Memeriksa identitas hasil server. Menerima JSON dengan satu field `result_id`. Status penyimpanan Phase 6A–6B masih ditangguhkan |
| `GET /api/v1/cctv/cameras`, `/api/v1/analytics/summary`, `/api/v1/analytics/trend`, `/api/v1/analytics/history` | Endpoint baca yang membutuhkan MySQL |
| `GET /api/v1/cctv/stream/{camera_id}`, `WS /api/v1/cctv/ws/{camera_id}` | Jalur MJPEG demo dan telemetri. Verifikasi kamera kebun aktual memerlukan integrasi berikutnya |

Pengaturan pemindaian ada di `INFERENCE_CONFIG`. `KAORA_DEVELOPER_DIAGNOSTICS=1` bersama `include_diagnostics=true` mengaktifkan pengukuran dan rincian penolakan per jendela. Permintaan dengan perubahan ambang pemindaian tidak memperoleh ID kelayakan simpan.

FastAPI hanya melakukan pemeriksaan koneksi ke schema MySQL terkonfigurasi saat startup. Model tetap dapat memproses foto saat database belum siap. Simpan kredensial lokal menggunakan format `.env.example`.

[Laporan Phase 6A–6B](../artifacts/phase6/README.md)
