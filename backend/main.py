import os
# Fix OpenMP runtime conflict on Windows
os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"

import io
import time
import asyncio
from typing import Optional, List, Dict
import numpy as np
from PIL import Image, ImageDraw, ImageFont

import torch
import torch.nn as nn
import torch.nn.functional as F
from torchvision import models, transforms

from fastapi import FastAPI, File, UploadFile, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

try:
    from backend.database import (
        get_all_cameras,
        get_analytics_summary_from_db,
        get_latest_camera_telemetry,
        get_recent_analysis_sessions,
        save_analysis_session,
    )
    from backend.seed import seed_database
except ImportError:
    from database import (
        get_all_cameras,
        get_analytics_summary_from_db,
        get_latest_camera_telemetry,
        get_recent_analysis_sessions,
        save_analysis_session,
    )
    from seed import seed_database

# ==============================================================================
# 1. Inisialisasi Aplikasi & Konfigurasi CORS
# ==============================================================================
app = FastAPI(
    title="Cocoa Ripeness CCTV AI Detection Backend",
    description="Backend API untuk deteksi posisi dan kematangan buah kakao berbasis Sliding Window + NMS Ensemble",
    version="2.0.0"
)

# Izinkan CORS agar frontend React (Vite / localhost) dapat mengakses seluruh endpoint
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Inisialisasi schema MySQL & isi data dummy awal jika database masih kosong
seed_database(force=False)

# ==============================================================================
# 2. Konfigurasi Device & Model
# ==============================================================================
device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
class_names = ['Immature', 'Mature', 'Overmature']

# Mapping kelas ke format status dan warna frontend
class_type_map = {
    'Mature': 'ripe',
    'Immature': 'unripe',
    'Overmature': 'overripe'
}

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

def download_models_if_not_exists():
    """Mengunduh checkpoint model jika belum ada di direktori lokal (hanya jika diaktifkan)"""
    if os.environ.get("AUTO_DOWNLOAD_MODELS", "0") != "1":
        return
    models_to_download = {
        "best_resnet18_cocoa.pth": "1JZ9IR4xkFfzCxqca0sNgQleA2io7b4U-",
        "best_efficientnet_b0_cocoa.pth": "1BfkROAHWNtWuJjhN7I1TO3-vs5qDxBWt"
    }
    try:
        import gdown
        for filename, file_id in models_to_download.items():
            dest_path = os.path.join(BASE_DIR, filename)
            if not os.path.exists(dest_path):
                print(f"[INFO] Sedang mengunduh {filename} dari Google Drive...")
                url = f'https://drive.google.com/uc?id={file_id}'
                gdown.download(url, dest_path, quiet=False)
                print(f"[INFO] Berhasil mengunduh {filename}!")
            else:
                print(f"[INFO] File lokal {filename} sudah tersedia di server.")
    except Exception as e:
        print(f"[WARN] Lewati auto-download: {e}")

# Panggil fungsi pengecekan file model jika diminta
download_models_if_not_exists()

def load_ensemble_models():
    """Memuat model ResNet18 dan EfficientNet-B0"""
    print(f"[INFO] Menggunakan perangkat komputasi: {device}")
    
    resnet_path = os.path.join(BASE_DIR, "best_resnet18_cocoa.pth")
    effnet_path = os.path.join(BASE_DIR, "best_efficientnet_b0_cocoa.pth")

    # --- Model 1: ResNet18 ---
    model_resnet = models.resnet18(weights=None)
    model_resnet.fc = nn.Linear(model_resnet.fc.in_features, len(class_names))
    if os.path.exists(resnet_path):
        try:
            ckpt_resnet = torch.load(resnet_path, map_location=device)
            state_dict_res = ckpt_resnet['model_state_dict'] if 'model_state_dict' in ckpt_resnet else ckpt_resnet
            model_resnet.load_state_dict(state_dict_res)
            print("[SUCCESS] Checkpoint ResNet18 berhasil dimuat!")
        except Exception as e:
            print(f"[WARN] Gagal memuat bobot ResNet18: {e}")
    else:
        print("[WARN] File best_resnet18_cocoa.pth tidak ditemukan, menggunakan arsitektur dasar.")
    model_resnet.to(device)
    model_resnet.eval()

    # --- Model 2: EfficientNet-B0 ---
    model_effnet = models.efficientnet_b0(weights=None)
    model_effnet.classifier[1] = nn.Linear(model_effnet.classifier[1].in_features, len(class_names))
    if os.path.exists(effnet_path):
        try:
            ckpt_effnet = torch.load(effnet_path, map_location=device)
            state_dict_eff = ckpt_effnet['model_state_dict'] if 'model_state_dict' in ckpt_effnet else ckpt_effnet
            model_effnet.load_state_dict(state_dict_eff)
            print("[SUCCESS] Checkpoint EfficientNet-B0 berhasil dimuat!")
        except Exception as e:
            print(f"[WARN] Gagal memuat bobot EfficientNet-B0: {e}")
    else:
        print("[WARN] File best_efficientnet_b0_cocoa.pth tidak ditemukan, menggunakan arsitektur dasar.")
    model_effnet.to(device)
    model_effnet.eval()

    return model_resnet, model_effnet

model_resnet, model_effnet = load_ensemble_models()


def _parse_centroid_array(path: str, expected_dim: int) -> torch.Tensor:
    """Memuat file centroid .npy (dict per kelas atau array 2D) dan melakukan normalisasi L2."""
    raw = np.load(path, allow_pickle=True)
    if isinstance(raw, np.ndarray) and raw.ndim == 0 and isinstance(raw.item(), dict):
        centroid_dict = raw.item()
        missing = [name for name in class_names if name not in centroid_dict]
        if missing:
            raise ValueError(f"Kelas centroid tidak lengkap di {path}: {missing}")
        arr = np.stack(
            [np.asarray(centroid_dict[name], dtype=np.float32) for name in class_names],
            axis=0,
        )
    else:
        arr = np.asarray(raw, dtype=np.float32)

    tensor = torch.from_numpy(arr).float().to(device)
    expected_shape = (len(class_names), expected_dim)
    if tuple(tensor.shape) != expected_shape:
        raise ValueError(
            f"Bentuk tensor centroid {path} tidak sesuai: {tuple(tensor.shape)} != {expected_shape}"
        )
    return F.normalize(tensor, p=2, dim=1)


def load_ood_centroids():
    """Memuat centroid vektor fitur ResNet18 dan EfficientNet-B0 untuk OOD filtering."""
    res_path = os.path.join(BASE_DIR, "resnet18_centroids.npy")
    eff_path = os.path.join(BASE_DIR, "efficientnet_b0_centroids.npy")

    if not os.path.exists(res_path) or not os.path.exists(eff_path):
        print(
            "[WARN] File centroid OOD (.npy) tidak ditemukan "
            f"(resnet={os.path.exists(res_path)}, effnet={os.path.exists(eff_path)}), "
            "filter OOD dinonaktifkan."
        )
        return None, None

    try:
        c_res = _parse_centroid_array(res_path, expected_dim=512)
        c_eff = _parse_centroid_array(eff_path, expected_dim=1280)
        print("[SUCCESS] Centroid OOD (.npy) berhasil dimuat!")
        return c_res, c_eff
    except Exception as e:
        print(f"[WARN] Gagal memuat centroid OOD (.npy): {e}")
        return None, None


centroids_res, centroids_eff = load_ood_centroids()


def forward_resnet_with_features(model: nn.Module, x: torch.Tensor):
    """Satu kali forward pass ResNet18 untuk mendapatkan logits dan fitur L2-normalized."""
    x = model.conv1(x)
    x = model.bn1(x)
    x = model.relu(x)
    x = model.maxpool(x)
    x = model.layer1(x)
    x = model.layer2(x)
    x = model.layer3(x)
    x = model.layer4(x)
    x = model.avgpool(x)
    feat = torch.flatten(x, 1)
    logits = model.fc(feat)
    return logits, F.normalize(feat, p=2, dim=1)


def forward_effnet_with_features(model: nn.Module, x: torch.Tensor):
    """Satu kali forward pass EfficientNet-B0 untuk mendapatkan logits dan fitur L2-normalized."""
    x = model.features(x)
    x = model.avgpool(x)
    feat = torch.flatten(x, 1)
    logits = model.classifier(feat)
    return logits, F.normalize(feat, p=2, dim=1)


transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
])

# ==============================================================================
# 3. Utilitas Post-Processing: Non-Maximum Suppression (NMS)
# ==============================================================================
def compute_iou(box1: List[int], box2: List[int]) -> float:
    """
    Menghitung Intersection over Union (IoU) antara dua kotak.
    Format box: [x1, y1, x2, y2]
    """
    x1 = max(box1[0], box2[0])
    y1 = max(box1[1], box2[1])
    x2 = min(box1[2], box2[2])
    y2 = min(box1[3], box2[3])

    inter_width = max(0, x2 - x1)
    inter_height = max(0, y2 - y1)
    inter_area = inter_width * inter_height

    area1 = (box1[2] - box1[0]) * (box1[3] - box1[1])
    area2 = (box2[2] - box2[0]) * (box2[3] - box2[1])
    union_area = area1 + area2 - inter_area

    if union_area <= 0:
        return 0.0
    return inter_area / union_area

def apply_nms(detections: List[Dict], iou_threshold: float = 0.35) -> List[Dict]:
    """
    Menyaring kotak-kotak bertumpuk dan hanya mempertahankan kotak
    dengan nilai confidence tertinggi untuk setiap buah kakao.
    """
    if not detections:
        return []

    # Urutkan kandidat berdasarkan confidence tertinggi ke terendah
    sorted_dets = sorted(detections, key=lambda d: d["confidence"], reverse=True)
    selected = []

    while sorted_dets:
        best = sorted_dets.pop(0)
        selected.append(best)

        remaining = []
        for det in sorted_dets:
            iou = compute_iou(best["box_xyxy"], det["box_xyxy"])
            if iou < iou_threshold:
                remaining.append(det)
        sorted_dets = remaining

    return selected

def is_not_just_background(crop_img: Image.Image) -> bool:
    """Filter untuk melewati area kosong/latar belakang polos demi efisiensi"""
    # Gunakan grayscale agar deviasi standar mengukur variasi tekstur spasial antar piksel,
    # bukan perbedaan warna antar channel R, G, B pada piksel yang sama
    gray = np.array(crop_img.convert("L"))
    if gray.std() < 16.0:
        return False
    return True

# ==============================================================================
# 4. Engine Deteksi: Batched Sliding Window + NMS
# ==============================================================================
def run_sliding_window_detection(
    image: Image.Image,
    crop_size: int = 280,
    stride: int = 96,
    conf_threshold: float = 0.75,
    iou_threshold: float = 0.25,
    min_logit: float = 2.5,
    min_similarity: float = 0.65,
    min_sim_eff: Optional[float] = None,
    batch_size: int = 16
) -> Dict:
    """
    Menjalankan multi-scale sliding window dengan edge snapping dan optimasi
    batching tensor, filter kesepakatan ensemble, serta NMS post-processing.
    """
    img_width, img_height = image.size
    min_dim = min(img_width, img_height)

    # Multi-scale scanning berdasarkan ukuran crop dasar (tanpa skala 0.75x)
    candidate_scales = [crop_size, int(crop_size * 1.35)]
    valid_scales = [s for s in candidate_scales if s <= min_dim]
    if not valid_scales:
        valid_scales = [min(crop_size, img_width, img_height)]

    crops_tensors = []
    crops_metadata = []

    # 1. Kumpulkan seluruh jendela pemindaian multi-scale dengan edge snapping
    for raw_scale in valid_scales:
        scale_crop = min(min_dim, max(80, raw_scale)) if min_dim < 80 else max(80, raw_scale)
        scale_stride = max(25, min(stride, scale_crop // 2))

        y_positions = list(range(0, img_height - scale_crop + 1, scale_stride))
        x_positions = list(range(0, img_width - scale_crop + 1, scale_stride))

        # Edge snapping agar tepi bawah dan kanan gambar tetap terpindai
        if y_positions and y_positions[-1] != img_height - scale_crop:
            y_positions.append(img_height - scale_crop)
        if x_positions and x_positions[-1] != img_width - scale_crop:
            x_positions.append(img_width - scale_crop)

        for y in y_positions:
            for x in x_positions:
                box = (x, y, x + scale_crop, y + scale_crop)
                crop_img = image.crop(box)

                if not is_not_just_background(crop_img):
                    continue

                tensor = transform(crop_img)
                crops_tensors.append(tensor)
                crops_metadata.append((x, y, scale_crop, scale_crop))

    raw_detections = []
    min_sim_res = min_similarity
    active_min_sim_eff = (
        min_sim_eff if min_sim_eff is not None else max(0.0, min_similarity - 0.40)
    )
    ood_enabled = (
        centroids_res is not None
        and centroids_eff is not None
        and (min_sim_res > 0 or min_sim_eff is not None)
    )
    passed_logit_count = 0
    passed_ood_count = 0
    sim_res_vals = []
    sim_eff_vals = []

    # 2. Eksekusi Inferensi dengan Batching (jauh lebih cepat daripada 1 per 1)
    if crops_tensors:
        for i in range(0, len(crops_tensors), batch_size):
            batch_chunk = torch.stack(crops_tensors[i:i + batch_size]).to(device)
            with torch.no_grad():
                out_res, feat_res = forward_resnet_with_features(model_resnet, batch_chunk)
                max_logit_res = torch.max(out_res, dim=1).values
                prob_res = torch.softmax(out_res, dim=1)

                out_eff, feat_eff = forward_effnet_with_features(model_effnet, batch_chunk)
                max_logit_eff = torch.max(out_eff, dim=1).values
                prob_eff = torch.softmax(out_eff, dim=1)

                if ood_enabled:
                    sim_matrix_res = torch.matmul(feat_res, centroids_res.T)
                    sim_matrix_eff = torch.matmul(feat_eff, centroids_eff.T)

                ensemble_probs = (prob_res + prob_eff) / 2.0
                confidences, predicted_indices = torch.max(ensemble_probs, dim=1)
                pred_res = torch.argmax(prob_res, dim=1)
                pred_eff = torch.argmax(prob_eff, dim=1)

            for j in range(len(confidences)):
                # Tolak kandidat jika aktivasi mentah sebelum Softmax lemah pada salah satu model
                if max_logit_res[j].item() < min_logit or max_logit_eff[j].item() < min_logit:
                    continue
                passed_logit_count += 1
                # Pastikan kedua model sepakat pada kelas kematangan yang sama
                if pred_res[j].item() != pred_eff[j].item():
                    continue
                conf_val = confidences[j].item()
                if conf_val >= conf_threshold:
                    x, y, w, h = crops_metadata[i + j]
                    pred_idx = predicted_indices[j].item()

                    if ood_enabled:
                        sim_res_val = sim_matrix_res[j].max().item()
                        sim_eff_val = sim_matrix_eff[j].max().item()
                        sim_res_vals.append(sim_res_val)
                        sim_eff_vals.append(sim_eff_val)
                        if sim_res_val < min_sim_res or sim_eff_val < active_min_sim_eff:
                            continue
                    passed_ood_count += 1

                    label_name = class_names[pred_idx]

                    raw_detections.append({
                        "box": {"x": x, "y": y, "width": w, "height": h},
                        "box_xyxy": [x, y, x + w, y + h],
                        "prediction": label_name,
                        "type": class_type_map.get(label_name, "unripe"),
                        "confidence": round(conf_val * 100, 2),
                        "probabilities": {
                            class_names[k]: round(ensemble_probs[j][k].item() * 100, 2)
                            for k in range(len(class_names))
                        }
                    })

    sim_res_range = (
        f"{min(sim_res_vals):.3f}..{max(sim_res_vals):.3f}" if sim_res_vals else "n/a"
    )
    sim_eff_range = (
        f"{min(sim_eff_vals):.3f}..{max(sim_eff_vals):.3f}" if sim_eff_vals else "n/a"
    )
    print(
        f"[OOD] windows={len(crops_tensors)} | lolos_logit={passed_logit_count} | "
        f"lolos_ood={passed_ood_count} (min_sim_res={min_sim_res:.2f}, "
        f"min_sim_eff={active_min_sim_eff:.2f}) | "
        f"sim_res={sim_res_range} | sim_eff={sim_eff_range}"
    )

    # 3. Post-Processing: Reduksi Redundansi dengan NMS
    final_detections = apply_nms(raw_detections, iou_threshold=iou_threshold)

    # 4. Format hasil akhir dengan koordinat persentase responsif untuk Frontend
    counts = {"Mature": 0, "Immature": 0, "Overmature": 0}
    for idx, det in enumerate(final_detections):
        det["id"] = idx + 1
        det["box_normalized"] = {
            "left": f"{(det['box']['x'] / img_width) * 100:.2f}%",
            "top": f"{(det['box']['y'] / img_height) * 100:.2f}%",
            "width": f"{(det['box']['width'] / img_width) * 100:.2f}%",
            "height": f"{(det['box']['height'] / img_height) * 100:.2f}%"
        }
        counts[det["prediction"]] = counts.get(det["prediction"], 0) + 1
        # Hapus kunci pembantu internal
        det.pop("box_xyxy", None)

    return {
        "image_size": {"width": img_width, "height": img_height},
        "raw_candidate_boxes": len(raw_detections),
        "total_detected_regions": len(final_detections),
        "counts": counts,
        "detections": final_detections
    }

# ==============================================================================
# 5. REST & WebSocket Endpoints
# ==============================================================================

@app.get("/")
def home():
    return {
        "status": "online",
        "service": "Cocoa Ripeness CCTV AI Detection Backend",
        "version": "2.0.0",
        "features": [
            "Ensemble ResNet18 + EfficientNet-B0",
            "Sliding Window Cropping with Batching",
            "Non-Maximum Suppression (NMS) Filtering",
            "Live MJPEG Stream & WebSocket Telemetry"
        ],
        "endpoints": {
            "detect_frame": "/api/v1/detect/frame",
            "legacy_detect": "/predict-sliding-window-ensemble",
            "cctv_cameras": "/api/v1/cctv/cameras",
            "cctv_stream": "/api/v1/cctv/stream/{camera_id}",
            "cctv_websocket": "/api/v1/cctv/ws/{camera_id}",
            "analytics_summary": "/api/v1/analytics/summary",
            "analytics_history": "/api/v1/analytics/history",
            "snapshot": "/api/v1/cctv/snapshot"
        }
    }

@app.post("/api/v1/detect/frame")
@app.post("/predict-sliding-window-ensemble")
async def detect_frame(
    file: UploadFile = File(...),
    camera_id: Optional[str] = Query(None, description="ID kamera sumber (opsional)"),
    conf_threshold: float = Query(0.75, ge=0.40, le=0.99, description="Ambang batas kepercayaan"),
    iou_threshold: float = Query(0.25, ge=0.10, le=0.80, description="Ambang batas IoU NMS"),
    crop_size: int = Query(280, ge=80, le=1600, description="Ukuran kotak pemindaian (px)"),
    stride: int = Query(96, ge=25, le=800, description="Pergeseran langkah pemindaian (px)"),
    min_logit: float = Query(2.5, ge=0.0, le=10.0, description="Ambang aktivasi mentah sebelum Softmax"),
    min_similarity: float = Query(0.65, ge=0.0, le=1.0, description="Ambang kemiripan vektor fitur OOD"),
    min_sim_eff: Optional[float] = Query(None, ge=-1.0, le=1.0, description="Ambang kemiripan vektor fitur OOD khusus EfficientNet-B0 (opsional)")
):
    """
    Endpoint utama deteksi objek buah kakao dan status kematangannya
    menggunakan Sliding Window yang telah disempurnakan dengan NMS.
    """
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File yang diunggah harus berupa gambar.")

    try:
        contents = await file.read()
        image = Image.open(io.BytesIO(contents)).convert("RGB")

        result = run_sliding_window_detection(
            image=image,
            crop_size=crop_size,
            stride=stride,
            conf_threshold=conf_threshold,
            iou_threshold=iou_threshold,
            min_logit=min_logit,
            min_similarity=min_similarity,
            min_sim_eff=min_sim_eff
        )
        result["filename"] = file.filename
        result["session_id"] = save_analysis_session(
            result=result,
            camera_id=camera_id,
            source_type="upload",
            filename=file.filename,
        )
        return result

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Terjadi kesalahan pemrosesan AI: {str(e)}")

@app.get("/api/v1/cctv/cameras")
def get_cctv_cameras():
    """Mengembalikan daftar kamera CCTV yang terdaftar pada database sistem kebun"""
    return get_all_cameras()

@app.get("/api/v1/analytics/summary")
def get_analytics_summary():
    """Menyediakan data ringkasan analitik buah kakao dari database untuk Dashboard & Analytics"""
    return get_analytics_summary_from_db()

@app.get("/api/v1/analytics/history")
def get_analytics_history(limit: int = Query(20, ge=1, le=100, description="Jumlah riwayat analisis")):
    """Mengembalikan riwayat sesi analisis AI yang tersimpan di database"""
    return get_recent_analysis_sessions(limit=limit)

# ==============================================================================
# 6. Generator Stream CCTV (MJPEG) dengan Overlay Kotak
# ==============================================================================
def generate_annotated_stream(camera_id: str):
    """
    Generator streaming MJPEG yang menggambar bounding box langsung di atas frame.
    Dapat digunakan langsung dengan tag <img src="/api/v1/cctv/stream/{id}" /> di browser.
    """
    # Warna kotak berdasarkan status
    color_palette = {
        "Mature": (250, 204, 21),    # Amber/Yellow
        "Immature": (52, 211, 153),   # Emerald/Green
        "Overmature": (239, 68, 68)   # Red
    }

    while True:
        # Buat frame kanvas simulasi pemandangan CCTV (atau frame riil dari kamera)
        img = Image.new("RGB", (640, 360), color=(30, 41, 59))
        draw = ImageDraw.Draw(img)

        # Header CCTV Info
        curr_time = time.strftime("%Y-%m-%d %H:%M:%S")
        draw.text((15, 12), f"LIVE: {camera_id} | {curr_time}", fill=(241, 245, 249))

        # Ambil koordinat deteksi terbaru untuk kamera ini dari database
        telemetry = get_latest_camera_telemetry(camera_id)
        for det in telemetry.get("detections", []):
            box = det["box"]
            b = [
                box["x"],
                box["y"],
                box["x"] + box["width"],
                box["y"] + box["height"],
            ]
            lbl = det["prediction"]
            conf = det["confidence"]
            col = color_palette.get(lbl, (255, 255, 255))

            # Gambar Bounding Box
            draw.rectangle(b, outline=col, width=3)
            # Gambar Label Banner
            draw.rectangle([b[0], b[1] - 22, b[0] + 130, b[1]], fill=col)
            draw.text((b[0] + 4, b[1] - 18), f"{lbl} {conf}%", fill=(0, 0, 0))

        buffer = io.BytesIO()
        img.save(buffer, format="JPEG", quality=80)
        frame_bytes = buffer.getvalue()

        # Format multipart/x-mixed-replace standar untuk streaming video HTTP
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')

        time.sleep(0.5)

@app.get("/api/v1/cctv/stream/{camera_id}")
def stream_cctv(camera_id: str):
    """Mengalirkan live stream video CCTV dengan overlay deteksi AI (MJPEG format)"""
    return StreamingResponse(
        generate_annotated_stream(camera_id),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )

# ==============================================================================
# 7. WebSocket Telemetri Real-Time
# ==============================================================================
@app.websocket("/api/v1/cctv/ws/{camera_id}")
async def websocket_cctv(websocket: WebSocket, camera_id: str):
    """
    WebSocket untuk streaming data koordinat bounding box dan persentase kematangan
    ke frontend secara real-time tanpa perlu polling HTTP.
    """
    await websocket.accept()
    print(f"[WS] Client terhubung ke kamera: {camera_id}")
    try:
        while True:
            # Kirim telemetri periodik dari database (setiap 2 detik)
            telemetry_data = get_latest_camera_telemetry(camera_id)
            await websocket.send_json(telemetry_data)
            await asyncio.sleep(2.0)
    except WebSocketDisconnect:
        print(f"[WS] Client terputus dari kamera: {camera_id}")
    except Exception as e:
        print(f"[WS] Error: {e}")

@app.post("/api/v1/cctv/snapshot")
async def save_snapshot(
    file: UploadFile = File(...),
    camera_id: Optional[str] = Query(None, description="ID kamera sumber (opsional)"),
):
    """Mengambil snapshot manual dan menyimpan log deteksi ke database"""
    contents = await file.read()
    image = Image.open(io.BytesIO(contents)).convert("RGB")
    result = run_sliding_window_detection(image=image)
    session_id = save_analysis_session(
        result=result,
        camera_id=camera_id,
        source_type="snapshot",
        filename=file.filename,
    )
    return {
        "status": "snapshot_saved",
        "session_id": session_id,
        "timestamp": int(time.time()),
        "analysis": result
    }