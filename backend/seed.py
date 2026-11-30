import argparse
import time
from typing import Dict, List, Optional, Tuple

try:
    from backend.database import get_db, init_db
except ImportError:
    from database import get_db, init_db


def _build_box(
    x: int,
    y: int,
    w: int,
    h: int,
    img_w: int,
    img_h: int,
    prediction: str,
    confidence: float,
) -> Dict:
    type_map = {
        "Mature": "ripe",
        "Immature": "unripe",
        "Overmature": "overripe",
    }
    probs = {
        "Immature": 4.0,
        "Mature": 4.0,
        "Overmature": 4.0,
    }
    probs[prediction] = round(confidence, 2)
    remainder = round(100.0 - confidence, 2)
    other_keys = [k for k in probs if k != prediction]
    probs[other_keys[0]] = round(remainder * 0.65, 2)
    probs[other_keys[1]] = round(remainder * 0.35, 2)

    return {
        "box_x": x,
        "box_y": y,
        "box_width": w,
        "box_height": h,
        "left_pct": f"{(x / img_w) * 100:.2f}%",
        "top_pct": f"{(y / img_h) * 100:.2f}%",
        "width_pct": f"{(w / img_w) * 100:.2f}%",
        "height_pct": f"{(h / img_h) * 100:.2f}%",
        "prediction": prediction,
        "type": type_map[prediction],
        "confidence": round(confidence, 2),
        "prob_immature": probs["Immature"],
        "prob_mature": probs["Mature"],
        "prob_overmature": probs["Overmature"],
    }


def seed_database(force: bool = False) -> bool:
    """
    Mengisi data dummy awal ke database MySQL jika tabel masih kosong (atau jika force=True).
    Mengembalikan True jika seeder dijalankan, False jika data sudah ada.
    """
    init_db()
    now_ts = int(time.time())

    with get_db() as conn:
        with conn.cursor() as cur:
            if not force:
                cur.execute("SELECT COUNT(*) AS cnt FROM cameras")
                existing_cams = int(cur.fetchone()["cnt"])
                cur.execute("SELECT COUNT(*) AS cnt FROM analysis_sessions")
                existing_sessions = int(cur.fetchone()["cnt"])
                if existing_cams > 0 and existing_sessions > 0:
                    return False

            if force:
                cur.execute("DELETE FROM detections")
                cur.execute("DELETE FROM analysis_sessions")
                cur.execute("DELETE FROM cameras")
                cur.execute("DELETE FROM garden_blocks")

            # 1. Seed Blok Kebun (Total = 48 pohon terpantau)
            blocks: List[Tuple[str, str, float, int, int]] = [
                ("A", "Blok A", 2.40, 14, now_ts),
                ("B", "Blok B", 2.00, 12, now_ts),
                ("C", "Blok C", 1.80, 12, now_ts),
                ("D", "Blok D", 1.50, 10, now_ts),
            ]
            cur.executemany(
                """
                INSERT INTO garden_blocks (id, name, area_ha, monitored_trees, created_at)
                VALUES (%s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE
                    name = VALUES(name),
                    area_ha = VALUES(area_ha),
                    monitored_trees = VALUES(monitored_trees)
                """,
                blocks,
            )

            # 2. Seed Kamera CCTV
            cameras: List[Tuple[str, str, Optional[str], str, str, int, int]] = [
                ("Cam A-01", "Cam A-01 (Blok A)", "A", "Blok A - Sektor 1", "online", now_ts, now_ts),
                ("Cam A-02", "Cam A-02 (Blok A)", "A", "Blok A - Sektor 2", "online", now_ts, now_ts),
                ("Cam B-01", "Cam B-01 (Blok B)", "B", "Blok B - Pohon Muda", "online", now_ts, now_ts),
                ("Cam C-01", "Cam C-01 (Blok C)", "C", "Blok C - Sektor Barat", "online", now_ts, now_ts),
                ("device", "📷 Kamera HP / Webcam", None, "Perangkat Pengguna", "ready", now_ts, now_ts),
            ]
            cur.executemany(
                """
                INSERT INTO cameras (id, name, block_id, location, status, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE
                    name = VALUES(name),
                    block_id = VALUES(block_id),
                    location = VALUES(location),
                    status = VALUES(status),
                    updated_at = VALUES(updated_at)
                """,
                cameras,
            )

            # 3. Seed Sesi Analisis & Deteksi Dummy
            # Total agregat: Mature = 94, Immature = 53, Overmature = 18 (Total = 165 buah)
            sessions_seed = [
                {
                    "camera_id": "Cam A-01",
                    "source_type": "seeded",
                    "filename": "cam_a01_morning_scan.jpg",
                    "mature": 32,
                    "immature": 14,
                    "overmature": 5,
                    "created_at": now_ts - 7200,
                    "sample_boxes": [
                        _build_box(120, 80, 140, 140, 640, 360, "Mature", 94.65),
                        _build_box(380, 100, 140, 140, 640, 360, "Immature", 88.30),
                    ],
                },
                {
                    "camera_id": "Cam A-02",
                    "source_type": "seeded",
                    "filename": "cam_a02_sector2_scan.jpg",
                    "mature": 28,
                    "immature": 12,
                    "overmature": 4,
                    "created_at": now_ts - 5400,
                    "sample_boxes": [
                        _build_box(95, 70, 130, 135, 640, 360, "Mature", 93.10),
                        _build_box(290, 110, 125, 130, 640, 360, "Mature", 91.45),
                        _build_box(460, 90, 120, 130, 640, 360, "Overmature", 86.20),
                    ],
                },
                {
                    "camera_id": "Cam B-01",
                    "source_type": "seeded",
                    "filename": "cam_b01_young_trees.jpg",
                    "mature": 16,
                    "immature": 18,
                    "overmature": 3,
                    "created_at": now_ts - 3600,
                    "sample_boxes": [
                        _build_box(140, 95, 135, 135, 640, 360, "Immature", 90.80),
                        _build_box(350, 85, 130, 135, 640, 360, "Mature", 89.40),
                    ],
                },
                {
                    "camera_id": "Cam C-01",
                    "source_type": "seeded",
                    "filename": "cam_c01_west_sector.jpg",
                    "mature": 18,
                    "immature": 9,
                    "overmature": 6,
                    "created_at": now_ts - 1800,
                    "sample_boxes": [
                        _build_box(110, 85, 130, 135, 640, 360, "Mature", 92.50),
                        _build_box(310, 105, 130, 130, 640, 360, "Overmature", 87.90),
                        _build_box(470, 95, 120, 125, 640, 360, "Immature", 85.60),
                    ],
                },
            ]

            for sess in sessions_seed:
                total_regions = sess["mature"] + sess["immature"] + sess["overmature"]
                cur.execute(
                    """
                    INSERT INTO analysis_sessions (
                        camera_id, source_type, filename,
                        image_width, image_height,
                        raw_candidate_boxes, total_detected_regions,
                        mature_count, immature_count, overmature_count,
                        created_at
                    ) VALUES (%s, %s, %s, 640, 360, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        sess["camera_id"],
                        sess["source_type"],
                        sess["filename"],
                        total_regions + 6,
                        total_regions,
                        sess["mature"],
                        sess["immature"],
                        sess["overmature"],
                        sess["created_at"],
                    ),
                )
                session_id = cur.lastrowid

                for box in sess["sample_boxes"]:
                    cur.execute(
                        """
                        INSERT INTO detections (
                            session_id,
                            box_x, box_y, box_width, box_height,
                            left_pct, top_pct, width_pct, height_pct,
                            prediction, type, confidence,
                            prob_immature, prob_mature, prob_overmature,
                            created_at
                        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        """,
                        (
                            session_id,
                            box["box_x"],
                            box["box_y"],
                            box["box_width"],
                            box["box_height"],
                            box["left_pct"],
                            box["top_pct"],
                            box["width_pct"],
                            box["height_pct"],
                            box["prediction"],
                            box["type"],
                            box["confidence"],
                            box["prob_immature"],
                            box["prob_mature"],
                            box["prob_overmature"],
                            sess["created_at"],
                        ),
                    )

    return True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seeder database MySQL Cocoa Monitor")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Hapus data lama dan isi ulang seluruh data dummy dari awal.",
    )
    args = parser.parse_args()

    ran = seed_database(force=args.reset)
    if ran:
        print("[SUCCESS] Database MySQL berhasil dibuat dan diisi data dummy awal.")
    else:
        print("[INFO] Database MySQL sudah memiliki data. Gunakan --reset untuk mengisi ulang.")
