import os
# Fix OpenMP runtime conflict on Windows
os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"

import io
import time
import asyncio
import hashlib
from itertools import islice
from typing import Optional, List, Dict, Literal
import numpy as np
import pymysql
from PIL import Image, ImageDraw, ImageFont, ImageOps

import torch
import torch.nn as nn
import torch.nn.functional as F
from torchvision import models, transforms

from fastapi import FastAPI, File, Form, UploadFile, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

try:
    from backend.database import (
        get_all_cameras,
        get_analytics_summary_from_db,
        get_detection_trend,
        get_latest_camera_telemetry,
        get_recent_analysis_sessions,
        probe_database,
        find_saved_result,
        save_analysis_session,
        persistence_schema_ready,
        PersistenceSchemaUnavailable,
    )
except ImportError:
    from database import (
        get_all_cameras,
        get_analytics_summary_from_db,
        get_detection_trend,
        get_latest_camera_telemetry,
        get_recent_analysis_sessions,
        probe_database,
        find_saved_result,
        save_analysis_session,
        persistence_schema_ready,
        PersistenceSchemaUnavailable,
    )

try:
    from backend.centroid_io import read_centroids
    from backend.detection_integrity import InvalidDetection, PendingResults, SaveRequest
    from backend.sliding_window import evaluate_windows, window_geometry
except ImportError:
    from centroid_io import read_centroids
    from detection_integrity import InvalidDetection, PendingResults, SaveRequest
    from sliding_window import evaluate_windows, window_geometry

from starlette.concurrency import run_in_threadpool
from PIL import UnidentifiedImageError

pending_results = PendingResults()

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

# Inisialisasi database bersifat non-blocking: AI readiness tidak boleh bergantung pada MySQL.
database_status = {"status": "unverified", "error": None}
try:
    probe_database()
    database_status = {"status": "ready", "error": None}
except Exception as exc:
    database_status = {"status": "unavailable", "error": type(exc).__name__}
    print(f"[WARN] Koneksi database belum siap ({type(exc).__name__}).")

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
MODEL_DIR = os.environ.get(
    "KAORA_MODEL_DIR",
    os.path.join(BASE_DIR, "models"),
)
RESNET_CHECKPOINT = os.environ.get(
    "RESNET18_CHECKPOINT",
    os.path.join(MODEL_DIR, "best_resnet18_cocoa.pth"),
)
EFFNET_CHECKPOINT = os.environ.get(
    "EFFNET_B0_CHECKPOINT",
    os.path.join(MODEL_DIR, "best_efficientnet_b0_cocoa.pth"),
)

INFERENCE_CONFIG = {
    "common": {
        "device": "auto",
        "input_resolution": [505, 505],
        "color_order": "RGB",
        "normalization": {"mean": [0.485, 0.456, 0.406], "std": [0.229, 0.224, 0.225]},
        "class_names": ["Immature", "Mature", "Overmature"],
        "ensemble": {"aggregation": "mean_softmax", "status": "PROVISIONAL"},
    },
    "roi": {
        "coordinate_format": "normalized_top_left_xywh",
        "minimum_width": 0.05,
        "minimum_height": 0.05,
        "padding_fraction": 0.0,
        "preprocessing": "exact_crop_505x505",
        "uncertain_threshold": 0.75,
    },
    "sliding_window": {
        "crop_size": 280,
        "stride_ratio": 0.35,
        "batch_size_cpu": 4,
        "batch_size_cuda": 8,
        "confidence_threshold": 0.75,
        "iou_threshold": 0.25,
        "min_logit": 2.5,
        "minimum_similarity_resnet18": 0.65,
        "minimum_similarity_effnet_b0": 0.25,
        "scale_multiplier": 1.35,
        "status": "HEURISTIC_UNVALIDATED",
    },
}

ensemble_status = {
    "resnet18": {"provided": False, "accessible": False, "deserialized": False, "compatible": False, "loaded": False, "forward_pass": False, "error": None},
    "efficientnet_b0": {"provided": False, "accessible": False, "deserialized": False, "compatible": False, "loaded": False, "forward_pass": False, "error": None},
    "ensemble": {"technical_ready": False, "forward_pass": False, "error": None},
    "class_mapping": {"status": "VERIFIED", "classes": class_names},
    "preprocessing": {
        "status": "PARTIALLY_VERIFIED",
        "input_resolution": [505, 505],
        "color_order": "RGB",
        "normalization": {"mean": [0.485, 0.456, 0.406], "std": [0.229, 0.224, 0.225]},
        "reason": "Inference sekarang menggunakan 505x505 sesuai transform notebook; validasi lapangan terhadap resolusi penuh masih perlu pembuktian tambahan.",
    },
    "accuracy": {"status": "UNVERIFIED", "reason": "Validasi akurasi tidak dapat dinyatakan hanya dari metadata checkpoint."},
}

def checkpoint_sha256(path: str) -> Optional[str]:
    try:
        digest = hashlib.sha256()
        with open(path, "rb") as file:
            for chunk in iter(lambda: file.read(1024 * 1024), b""):
                digest.update(chunk)
        return digest.hexdigest()
    except Exception:
        return None

def download_models_if_not_exists():
    """Automatic model downloads are disabled; production only loads configured local artifacts."""
    return

def _get_state_dict(checkpoint):
    if isinstance(checkpoint, dict):
        for key in ("model_state_dict", "state_dict"):
            if key in checkpoint:
                return checkpoint[key], key
    return checkpoint, "raw"

def _validate_checkpoint_status(name, path, status):
    status.update({
        **dict.fromkeys(("deserialized", "compatible", "loaded", "forward_pass"), False),
        "provided": os.path.isfile(path),
        "accessible": os.path.isfile(path) and os.access(path, os.R_OK),
        "path": path,
        "sha256": checkpoint_sha256(path) if os.path.isfile(path) else None,
        "error": None,
    })
    status.pop("state_dict_key", None)
    if not status["provided"]:
        status["error"] = f"Checkpoint tidak ditemukan: {path}"

def load_ensemble_models():
    """Memuat model ResNet18 dan EfficientNet-B0"""
    print(f"[INFO] Menggunakan perangkat komputasi: {device}")
    resnet_path = RESNET_CHECKPOINT
    effnet_path = EFFNET_CHECKPOINT
    res_status = ensemble_status["resnet18"]
    eff_status = ensemble_status["efficientnet_b0"]
    _validate_checkpoint_status("resnet18", resnet_path, res_status)
    _validate_checkpoint_status("efficientnet_b0", effnet_path, eff_status)

    # --- Model 1: ResNet18 ---
    model_resnet = None
    if os.path.exists(resnet_path):
        try:
            ckpt_resnet = torch.load(resnet_path, map_location="cpu", weights_only=True)
            res_status["deserialized"] = True
            state_dict_res, res_status["state_dict_key"] = _get_state_dict(ckpt_resnet)
            candidate_resnet = models.resnet18(weights=None)
            candidate_resnet.fc = nn.Linear(candidate_resnet.fc.in_features, len(class_names))
            candidate_resnet.load_state_dict(state_dict_res, strict=True)
            res_status["compatible"] = True
            candidate_resnet.to(device)
            candidate_resnet.eval()
            with torch.no_grad():
                probe = candidate_resnet(torch.zeros((1, 3, 505, 505), device=device))
                res_status["forward_pass"] = bool(probe.shape == (1, len(class_names)) and torch.isfinite(probe).all())
            if not res_status["forward_pass"]:
                raise RuntimeError("Forward pass ResNet18 menghasilkan output tidak valid.")
            model_resnet = candidate_resnet
            res_status["loaded"] = True
            res_status["error"] = None
            print("[SUCCESS] Checkpoint ResNet18 berhasil dimuat!")
        except Exception as e:
            res_status["error"] = f"{type(e).__name__}: {e}"
            print(f"[FAIL] Gagal memuat bobot ResNet18: {e}")
    else:
        print(f"[FAIL] File ResNet18 tidak ditemukan: {resnet_path}")

    # --- Model 2: EfficientNet-B0 ---
    model_effnet = None
    if os.path.exists(effnet_path):
        try:
            ckpt_effnet = torch.load(effnet_path, map_location="cpu", weights_only=True)
            eff_status["deserialized"] = True
            state_dict_eff, eff_status["state_dict_key"] = _get_state_dict(ckpt_effnet)
            candidate_effnet = models.efficientnet_b0(weights=None)
            candidate_effnet.classifier[1] = nn.Linear(candidate_effnet.classifier[1].in_features, len(class_names))
            candidate_effnet.load_state_dict(state_dict_eff, strict=True)
            eff_status["compatible"] = True
            candidate_effnet.to(device)
            candidate_effnet.eval()
            with torch.no_grad():
                probe = candidate_effnet(torch.zeros((1, 3, 505, 505), device=device))
                eff_status["forward_pass"] = bool(probe.shape == (1, len(class_names)) and torch.isfinite(probe).all())
            if not eff_status["forward_pass"]:
                raise RuntimeError("Forward pass EfficientNet-B0 menghasilkan output tidak valid.")
            model_effnet = candidate_effnet
            eff_status["loaded"] = True
            eff_status["error"] = None
            print("[SUCCESS] Checkpoint EfficientNet-B0 berhasil dimuat!")
        except Exception as e:
            eff_status["error"] = f"{type(e).__name__}: {e}"
            print(f"[FAIL] Gagal memuat bobot EfficientNet-B0: {e}")
    else:
        print(f"[FAIL] File EfficientNet-B0 tidak ditemukan: {effnet_path}")

    ensemble_status["ensemble"]["technical_ready"] = (
        res_status["loaded"] and eff_status["loaded"]
    )
    ensemble_status["ensemble"]["forward_pass"] = (
        res_status["forward_pass"] and eff_status["forward_pass"]
    )
    ensemble_status["ensemble"]["error"] = (
        None
        if ensemble_status["ensemble"]["technical_ready"]
        else "Ensemble tetap tidak siap karena salah satu atau kedua checkpoint maturity tidak berhasil dimuat."
    )

    return model_resnet, model_effnet

model_resnet, model_effnet = load_ensemble_models()


def _parse_centroid_array(path: str, expected_dim: int) -> torch.Tensor:
    values = read_centroids(path, class_names, expected_dim)
    return F.normalize(torch.from_numpy(values).to(device), p=2, dim=1)


def load_ood_centroids():
    """Memuat centroid vektor fitur ResNet18 dan EfficientNet-B0 untuk OOD filtering."""
    res_path = os.path.join(BASE_DIR, "resnet18_centroids.npy")
    eff_path = os.path.join(BASE_DIR, "efficientnet_b0_centroids.npy")

    if not os.path.exists(res_path) or not os.path.exists(eff_path):
        print(
            "[WARN] File centroid OOD (.npy) tidak ditemukan "
            f"(resnet={os.path.exists(res_path)}, effnet={os.path.exists(eff_path)}), "
            "pipeline sliding window belum siap."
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
WINDOW_CONFIG = INFERENCE_CONFIG["sliding_window"]
MAX_WINDOWS = 2048


def pipeline_ready():
    return ensemble_status["ensemble"]["technical_ready"] and centroids_res is not None and centroids_eff is not None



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
    transforms.Resize((505, 505)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
])

def validate_and_extract_roi(
    image: Image.Image,
    roi_x: float,
    roi_y: float,
    roi_width: float,
    roi_height: float,
    *,
    materialize: bool = True,
) -> Dict:
    """Convert a normalized top-left XYWH ROI to an exact PIL crop."""
    values = [roi_x, roi_y, roi_width, roi_height]
    if not all(isinstance(value, (int, float)) and np.isfinite(value) for value in values):
        raise ValueError("Koordinat kalibrasi harus berupa angka terhingga.")
    if roi_x < 0 or roi_y < 0 or roi_x + roi_width > 1 + 1e-9 or roi_y + roi_height > 1 + 1e-9:
        raise ValueError("Kotak kalibrasi harus berada di dalam gambar.")
    if roi_width <= 0 or roi_height <= 0:
        raise ValueError("Ukuran kotak kalibrasi harus lebih dari nol.")
    if materialize and (roi_width < INFERENCE_CONFIG["roi"]["minimum_width"]
                        or roi_height < INFERENCE_CONFIG["roi"]["minimum_height"]):
        raise ValueError("Area klasifikasi minimal 5% dari lebar dan tinggi gambar.")

    image_width, image_height = image.size
    left = int(round(roi_x * image_width))
    top = int(round(roi_y * image_height))
    right = int(round((roi_x + roi_width) * image_width))
    bottom = int(round((roi_y + roi_height) * image_height))
    left = max(0, min(image_width - 1, left))
    top = max(0, min(image_height - 1, top))
    right = max(left + 1, min(image_width, right))
    bottom = max(top + 1, min(image_height, bottom))

    return {
        "crop": image.crop((left, top, right, bottom)) if materialize else None,
        "normalized": {
            "x": roi_x,
            "y": roi_y,
            "width": roi_width,
            "height": roi_height,
        },
        "pixel": {"left": left, "top": top, "right": right, "bottom": bottom},
        "effective_crop_size": [right - left, bottom - top],
    }

def run_calibrated_roi_inference(
    image: Image.Image,
    roi_x: float,
    roi_y: float,
    roi_width: float,
    roi_height: float,
) -> Dict:
    """Run conditional maturity inference for one user-selected ROI."""
    if not ensemble_status["ensemble"]["technical_ready"]:
        raise RuntimeError(ensemble_status["ensemble"]["error"])

    oriented = ImageOps.exif_transpose(image).convert("RGB")
    roi = validate_and_extract_roi(oriented, roi_x, roi_y, roi_width, roi_height)
    tensor = transform(roi["crop"]).unsqueeze(0).to(device)

    with torch.inference_mode():
        logits_res = model_resnet(tensor)
        probs_res = torch.softmax(logits_res, dim=1)[0]
        logits_eff = model_effnet(tensor)
        probs_eff = torch.softmax(logits_eff, dim=1)[0]
        ensemble_probs = (probs_res + probs_eff) / 2.0

    res_index = int(torch.argmax(probs_res).item())
    eff_index = int(torch.argmax(probs_eff).item())
    ensemble_index = int(torch.argmax(ensemble_probs).item())
    ensemble_confidence = float(ensemble_probs[ensemble_index].item())
    model_agreement = res_index == eff_index
    uncertain = (not model_agreement) or ensemble_confidence < INFERENCE_CONFIG["roi"]["uncertain_threshold"]
    return {
        "analysis_mode": "calibrated_roi",
        "model_readiness": "READY",
        "selected_roi": roi["normalized"],
        "effective_crop": {
            "pixel": roi["pixel"],
            "size": roi["effective_crop_size"],
            "padding_fraction": INFERENCE_CONFIG["roi"]["padding_fraction"],
            "preprocessing": INFERENCE_CONFIG["roi"]["preprocessing"],
            "input_tensor_shape": [1, 3, 505, 505],
        },
        "individual_models": {
            "resnet18": {
                "prediction": class_names[res_index],
                "probabilities": {
                    name: round(float(probs_res[index].item()), 6)
                    for index, name in enumerate(class_names)
                },
            },
            "efficientnet_b0": {
                "prediction": class_names[eff_index],
                "probabilities": {
                    name: round(float(probs_eff[index].item()), 6)
                    for index, name in enumerate(class_names)
                },
            },
        },
        "ensemble": {
            "prediction": class_names[ensemble_index],
            "confidence": round(ensemble_confidence, 6),
            "probabilities": {
                name: round(float(ensemble_probs[index].item()), 6)
                for index, name in enumerate(class_names)
            },
            "model_agreement": model_agreement,
            "uncertain": uncertain,
        },
        "result_validity": "UNCERTAIN_MATURITY" if uncertain else "MATURITY_CLASSIFIED",
        "save_eligible": False,
        "note": "Klasifikasi kematangan untuk area pilihan pengguna.",
    }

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
    crop_size: int = WINDOW_CONFIG["crop_size"],
    stride: Optional[int] = None,
    conf_threshold: float = WINDOW_CONFIG["confidence_threshold"],
    iou_threshold: float = WINDOW_CONFIG["iou_threshold"],
    min_logit: float = WINDOW_CONFIG["min_logit"],
    min_similarity: float = WINDOW_CONFIG["minimum_similarity_resnet18"],
    min_sim_eff: Optional[float] = None,
    batch_size: Optional[int] = None,
    include_diagnostics: bool = False,
) -> Dict:
    if not pipeline_ready():
        raise RuntimeError("Model dan centroid sliding window harus siap.")
    width, height = image.size
    stride = stride if stride is not None else max(25, round(crop_size * WINDOW_CONFIG["stride_ratio"]))
    minimum_eff = WINDOW_CONFIG["minimum_similarity_effnet_b0"] if min_sim_eff is None else min_sim_eff
    batch_size = batch_size or WINDOW_CONFIG["batch_size_" + device.type]

    def forward(batch):
        batch = batch.to(device)
        return (*forward_resnet_with_features(model_resnet, batch),
                *forward_effnet_with_features(model_effnet, batch))

    started = time.perf_counter()
    windows = list(islice(window_geometry(width, height, crop_size, stride, WINDOW_CONFIG["scale_multiplier"]),
                          MAX_WINDOWS + 1))
    if len(windows) > MAX_WINDOWS:
        raise HTTPException(413, detail={"code": "TOO_MANY_WINDOWS", "message": "Gunakan foto beresolusi lebih kecil atau perbesar panduan kalibrasi."})
    generation_ms = (time.perf_counter() - started) * 1000
    candidates, funnel, records, timings = evaluate_windows(
        image, windows, transform, forward,
        (centroids_res, centroids_eff), (min_logit, conf_threshold, min_similarity, minimum_eff),
        batch_size, include_diagnostics,
    )
    raw = []
    for x, y, size, number, index, confidence, probabilities in candidates:
        label = class_names[index]
        raw.append({
            "window_id": number, "box": {"x": x, "y": y, "width": size, "height": size},
            "box_xyxy": [x, y, x + size, y + size], "prediction": label,
            "type": class_type_map[label], "confidence": round(confidence * 100, 2),
            "probabilities": dict(zip(class_names, [round(value * 100, 2) for value in probabilities])),
        })
    started = time.perf_counter()
    final = apply_nms(raw, iou_threshold)
    timings.update(nms=(time.perf_counter() - started) * 1000, window_generation=generation_ms)
    surviving = {detection["window_id"] for detection in final}
    counts = dict.fromkeys(class_names, 0)
    for index, detection in enumerate(final, 1):
        box = detection["box"]
        detection["id"] = index
        detection["box_normalized"] = {
            key: f"{box[axis] / dimension * 100:.2f}%"
            for key, axis, dimension in (("left", "x", width), ("top", "y", height),
                                         ("width", "width", width), ("height", "height", height))
        }
        detection.pop("box_xyxy")
        detection.pop("window_id")
        counts[detection["prediction"]] += 1

    result = {"image_size": {"width": width, "height": height}, "raw_candidate_boxes": len(raw),
              "total_detected_regions": len(final), "counts": counts, "detections": final}
    if include_diagnostics:
        for record in records:
            if "predicted_index" in record:
                record["predicted_class"] = class_names[record.pop("predicted_index")]
            if record["rejection_stage"] == "PRE_NMS":
                record["rejection_stage"] = "ACCEPTED" if record["window_id"] in surviving else "NMS"
        funnel.update(pre_nms_candidates=len(raw), post_nms_candidates=len(final),
                      final_detections=len(final), duplicate_windows=0)
        result["diagnostics"] = {
            "effective_config": {"crop_size": crop_size, "stride": stride, "batch_size": batch_size,
                                 "conf_threshold": conf_threshold, "iou_threshold": iou_threshold,
                                 "min_logit": min_logit, "min_similarity": min_similarity,
                                 "min_sim_eff": minimum_eff, "input_resolution": INFERENCE_CONFIG["common"]["input_resolution"]},
            "funnel": funnel, "windows": records, "timings_ms": timings,
        }
    return result


# ==============================================================================
# 5. REST & WebSocket Endpoints
# ==============================================================================

@app.get("/")
def home():
    return {
        "status": "online",
        "service": "Cocoa Ripeness CCTV AI Detection Backend",
        "version": "2.0.0",
        "model_ready": ensemble_status["ensemble"]["technical_ready"],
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
            "analytics_trend": "/api/v1/analytics/trend",
            "analytics_history": "/api/v1/analytics/history",
            "snapshot": "/api/v1/cctv/snapshot"
        }
    }

@app.get("/api/v1/models/status")
def get_model_status():
    public_ensemble = {
        name: {key: value for key, value in entry.items() if key not in {"path", "error"}}
        for name, entry in ensemble_status.items()
    }
    return {
        "api": "ready", "device": str(device), "database": database_status,
        "ensemble": public_ensemble, "ready_for_inference": pipeline_ready(),
        "sliding_window_ready": pipeline_ready(),
        "centroids_ready": centroids_res is not None and centroids_eff is not None,
        "localization": "sliding_window_candidates",
        "inference_config": INFERENCE_CONFIG,
    }


def persistence_enabled():
    return os.environ.get("KAORA_ENABLE_PERSISTENCE") == "1"


def database_unavailable():
    database_status.update(status="unavailable", error="MySQLError")
    return HTTPException(503, detail={"code": "DATABASE_UNAVAILABLE", "message": "Database belum tersedia. Coba lagi."})


def read_database(query, *args, **kwargs):
    try:
        result = query(*args, **kwargs)
    except pymysql.MySQLError as exc:
        raise database_unavailable() from exc
    database_status.update(status="ready", error=None)
    return result


@app.post("/api/v1/results/save")
def save_detection_result(payload: SaveRequest):
    entry = pending_results.get(payload.result_id)
    if not persistence_enabled():
        if entry is None:
            raise HTTPException(404, detail={"code": "UNKNOWN_RESULT", "message": "Hasil tidak dikenal atau sudah kedaluwarsa."})
        if database_status["status"] != "ready":
            raise database_unavailable()
        raise HTTPException(409, detail={"code": "PERSISTENCE_DEFERRED", "message": "Penyimpanan menunggu verifikasi integrasi MySQL."})

    try:
        existing = find_saved_result(payload.result_id)
        if existing is not None:
            database_status.update(status="ready", error=None)
            return {"session_id": existing}
        if entry is None:
            raise HTTPException(404, detail={"code": "UNKNOWN_RESULT", "message": "Hasil tidak dikenal atau sudah kedaluwarsa. Jalankan deteksi ulang."})
        if not pipeline_ready():
            raise HTTPException(503, detail={"code": "MODEL_NOT_READY", "message": "Pipeline deteksi belum siap."})
        result, source_type, camera_id = entry
        session_id = save_analysis_session(result, camera_id, source_type, result_id=payload.result_id)
    except InvalidDetection as exc:
        raise HTTPException(422, detail={"code": "INVALID_RESULT", "message": str(exc)}) from exc
    except PersistenceSchemaUnavailable as exc:
        raise HTTPException(503, detail={"code": "PERSISTENCE_SCHEMA_UNAVAILABLE", "message": "Skema penyimpanan belum siap."}) from exc
    except pymysql.MySQLError as exc:
        raise database_unavailable() from exc
    database_status.update(status="ready", error=None)
    return {"session_id": session_id}


def can_persist():
    if not persistence_enabled():
        return False
    try:
        persistence_schema_ready()
    except pymysql.MySQLError:
        database_unavailable()
        return False
    except PersistenceSchemaUnavailable:
        return False
    database_status.update(status="ready", error=None)
    return True


MAX_UPLOAD_BYTES = 16 * 1024 * 1024
MAX_IMAGE_PIXELS = 16_000_000


def decode_image(contents):
    try:
        with Image.open(io.BytesIO(contents)) as image:
            if image.format not in {"JPEG", "PNG", "WEBP"}:
                raise ValueError("Gunakan gambar JPG, PNG, atau WebP.")
            if image.width * image.height > MAX_IMAGE_PIXELS:
                raise HTTPException(413, detail={"code": "IMAGE_TOO_LARGE", "message": "Resolusi gambar melebihi 16 megapiksel."})
            return ImageOps.exif_transpose(image).convert("RGB")
    except Image.DecompressionBombError as exc:
        raise HTTPException(413, detail={"code": "IMAGE_TOO_LARGE", "message": "Resolusi gambar terlalu besar."}) from exc
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(400, detail={"code": "INVALID_IMAGE", "message": "Gambar JPG, PNG, atau WebP tidak dapat dibaca."}) from exc


async def read_image(file):
    contents = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, detail={"code": "IMAGE_TOO_LARGE", "message": "Berkas gambar melebihi 16 MiB."})
    return await run_in_threadpool(decode_image, contents)


def calibrated_crop_size(image, values):
    if all(value is None for value in values):
        return None
    if any(value is None for value in values):
        raise HTTPException(422, detail={"code": "INVALID_ROI", "message": "Lengkapi keempat koordinat kalibrasi."})
    try:
        roi = validate_and_extract_roi(image, *values, materialize=False)
    except ValueError as exc:
        raise HTTPException(422, detail={"code": "INVALID_ROI", "message": str(exc)}) from exc
    width, height = roi["effective_crop_size"]
    return max(80, min(1600, round((width * height) ** 0.5)))


def describe_detection(result, source_type, camera_id, filename, eligible=True, issue_result=True):
    accepted = result["total_detected_regions"] > 0
    result.update(analysis_mode="sliding_window", session_id=None, filename=filename,
                  result_validity="ACCEPTED_DETECTIONS" if accepted else "NO_CANDIDATES",
                  save_eligible=accepted and eligible and issue_result,
                  persistence_available=False, persistence_enabled=persistence_enabled(),
                  database_available=database_status["status"] == "ready")
    if result["save_eligible"]:
        result["result_id"] = pending_results.issue(result, source_type, camera_id)
        result["persistence_available"] = can_persist()
        result["database_available"] = database_status["status"] == "ready"
    return result


def require_pipeline():
    if not pipeline_ready():
        raise HTTPException(503, detail={"code": "PIPELINE_NOT_READY", "message": "Model atau centroid deteksi belum siap."})


@app.post("/api/v1/detect/roi")
async def detect_calibrated_roi(
    file: UploadFile = File(...),
    roi_x: float = Form(...),
    roi_y: float = Form(...),
    roi_width: float = Form(...),
    roi_height: float = Form(...),
):
    if not ensemble_status["ensemble"]["technical_ready"]:
        raise HTTPException(503, detail={"code": "MODEL_NOT_READY", "message": "Model kematangan belum siap."})
    image = await read_image(file)
    try:
        return await run_in_threadpool(run_calibrated_roi_inference, image, roi_x, roi_y, roi_width, roi_height)
    except ValueError as exc:
        raise HTTPException(422, detail={"code": "INVALID_ROI", "message": str(exc)}) from exc


@app.post("/api/v1/detect/frame")
@app.post("/predict-sliding-window-ensemble")
async def detect_frame(
    file: UploadFile = File(...),
    camera_id: Optional[str] = Query(None, max_length=64),
    preview: bool = Query(False),
    conf_threshold: Optional[float] = Query(None, ge=0.40, le=0.99),
    iou_threshold: Optional[float] = Query(None, ge=0.10, le=0.80),
    crop_size: Optional[int] = Query(None, ge=80, le=1600),
    stride: Optional[int] = Query(None, ge=25, le=800),
    min_logit: Optional[float] = Query(None, ge=0.0, le=10.0),
    min_similarity: Optional[float] = Query(None, ge=0.0, le=1.0),
    min_sim_eff: Optional[float] = Query(None, ge=-1.0, le=1.0),
    include_diagnostics: bool = Query(False),
    roi_x: Optional[float] = Form(None),
    roi_y: Optional[float] = Form(None),
    roi_width: Optional[float] = Form(None),
    roi_height: Optional[float] = Form(None),
):
    require_pipeline()
    image = await read_image(file)
    guide = await run_in_threadpool(calibrated_crop_size, image, (roi_x, roi_y, roi_width, roi_height))
    options = {key: value for key, value in {
        "conf_threshold": conf_threshold, "iou_threshold": iou_threshold, "crop_size": crop_size,
        "stride": stride, "min_logit": min_logit, "min_similarity": min_similarity, "min_sim_eff": min_sim_eff,
    }.items() if value is not None}
    tuned = bool(set(options) - {"crop_size"})
    if guide is not None:
        options["crop_size"] = guide
    result = await run_in_threadpool(
        run_sliding_window_detection, image, **options,
        include_diagnostics=include_diagnostics and os.environ.get("KAORA_DEVELOPER_DIAGNOSTICS") == "1",
    )
    return describe_detection(result, "upload", camera_id, file.filename, eligible=not tuned, issue_result=not preview)


@app.get("/api/v1/cctv/cameras")
def get_cctv_cameras():
    return read_database(get_all_cameras)


@app.get("/api/v1/analytics/summary")
def get_analytics_summary():
    return read_database(get_analytics_summary_from_db)


@app.get("/api/v1/analytics/trend")
def get_analytics_trend(period: Literal["24h", "7d", "30d", "6m"] = "7d"):
    return read_database(get_detection_trend, period)


@app.get("/api/v1/analytics/history")
def get_analytics_history(limit: int = Query(20, ge=1, le=100), saved_only: bool = False):
    return read_database(get_recent_analysis_sessions, limit, saved_only=saved_only)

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
        draw.text((15, 12), f"ARSIP: {camera_id} | {curr_time}", fill=(241, 245, 249))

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
    """Menampilkan kanvas MJPEG dari hasil tersimpan untuk kamera ini."""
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
    camera_id: Optional[str] = Query(None, max_length=64, description="ID kamera sumber (opsional)"),
    crop_size: Optional[int] = Query(None, ge=80, le=1600),
):
    """Analyze a manual snapshot through the same sliding-window engine."""
    require_pipeline()
    image = await read_image(file)
    options = {"crop_size": crop_size} if crop_size is not None else {}
    result = await run_in_threadpool(run_sliding_window_detection, image, **options)
    return {
        "status": "snapshot_analyzed", "session_id": None, "timestamp": int(time.time()),
        "analysis": describe_detection(result, "snapshot", camera_id, file.filename),
    }
