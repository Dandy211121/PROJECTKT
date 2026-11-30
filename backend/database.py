import os
import time
from contextlib import contextmanager
from typing import Any, Dict, List, Optional

import pymysql
from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(BASE_DIR)
SCHEMA_PATH = os.path.join(BASE_DIR, "schema.sql")

# Muat .env dari folder backend atau root project (tanpa menimpa env var yang sudah diset)
load_dotenv(os.path.join(BASE_DIR, ".env"), override=False)
load_dotenv(os.path.join(ROOT_DIR, ".env"), override=False)


def get_db_config() -> Dict[str, Any]:
    return {
        "host": os.environ.get("DB_HOST", "127.0.0.1"),
        "port": int(os.environ.get("DB_PORT", "3306")),
        "user": os.environ.get("DB_USER", "root"),
        "password": os.environ.get("DB_PASSWORD", ""),
        "database": os.environ.get("DB_NAME", "cocoa_monitor"),
        "charset": "utf8mb4",
    }


def ensure_database_exists() -> None:
    """Membuat database MySQL jika belum ada."""
    cfg = get_db_config()
    db_name = cfg["database"]
    safe_db_name = db_name.replace("`", "``")

    conn = pymysql.connect(
        host=cfg["host"],
        port=cfg["port"],
        user=cfg["user"],
        password=cfg["password"],
        charset=cfg["charset"],
        autocommit=True,
    )
    try:
        with conn.cursor() as cur:
            cur.execute(
                f"CREATE DATABASE IF NOT EXISTS `{safe_db_name}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
            )
    finally:
        conn.close()


@contextmanager
def get_db():
    cfg = get_db_config()
    conn = pymysql.connect(
        host=cfg["host"],
        port=cfg["port"],
        user=cfg["user"],
        password=cfg["password"],
        database=cfg["database"],
        charset=cfg["charset"],
        cursorclass=pymysql.cursors.DictCursor,
        autocommit=False,
    )
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    """Membuat database & tabel dari schema.sql jika belum tersedia."""
    ensure_database_exists()

    with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
        raw_sql = f.read()

    # Pisahkan statement SQL dan bersihkan baris komentar
    cleaned_lines = [
        line for line in raw_sql.splitlines() if not line.strip().startswith("--")
    ]
    statements = [
        stmt.strip()
        for stmt in "\n".join(cleaned_lines).split(";")
        if stmt.strip()
    ]

    with get_db() as conn:
        with conn.cursor() as cur:
            for stmt in statements:
                cur.execute(stmt)


def get_all_cameras() -> List[Dict[str, Any]]:
    """Mengambil seluruh daftar kamera terdaftar dari database MySQL."""
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, name, block_id, location, status, updated_at
                FROM cameras
                ORDER BY CASE WHEN id = 'device' THEN 1 ELSE 0 END, id ASC
                """
            )
            rows = cur.fetchall()
    return [
        {
            "id": row["id"],
            "name": row["name"],
            "block_id": row["block_id"],
            "location": row["location"],
            "status": row["status"],
            "updated_at": int(row["updated_at"]),
        }
        for row in rows
    ]


def save_analysis_session(
    result: Dict[str, Any],
    camera_id: Optional[str] = None,
    source_type: str = "upload",
    filename: Optional[str] = None,
) -> int:
    """Menyimpan hasil deteksi AI (sesi dan setiap bounding box) ke MySQL."""
    now_ts = int(time.time())
    counts = result.get("counts", {})
    image_size = result.get("image_size", {})
    detections = result.get("detections", [])

    with get_db() as conn:
        with conn.cursor() as cur:
            resolved_camera_id = None
            if camera_id:
                cur.execute("SELECT 1 FROM cameras WHERE id = %s", (camera_id,))
                if cur.fetchone():
                    resolved_camera_id = camera_id

            cur.execute(
                """
                INSERT INTO analysis_sessions (
                    camera_id, source_type, filename,
                    image_width, image_height,
                    raw_candidate_boxes, total_detected_regions,
                    mature_count, immature_count, overmature_count,
                    created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    resolved_camera_id,
                    source_type,
                    filename or result.get("filename"),
                    int(image_size.get("width", 640)),
                    int(image_size.get("height", 360)),
                    int(result.get("raw_candidate_boxes", 0)),
                    int(result.get("total_detected_regions", len(detections))),
                    int(counts.get("Mature", 0)),
                    int(counts.get("Immature", 0)),
                    int(counts.get("Overmature", 0)),
                    now_ts,
                ),
            )
            session_id = cur.lastrowid

            for det in detections:
                box = det.get("box", {})
                norm = det.get("box_normalized", {})
                probs = det.get("probabilities", {})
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
                        int(box.get("x", 0)),
                        int(box.get("y", 0)),
                        int(box.get("width", 0)),
                        int(box.get("height", 0)),
                        str(norm.get("left", "0.00%")),
                        str(norm.get("top", "0.00%")),
                        str(norm.get("width", "0.00%")),
                        str(norm.get("height", "0.00%")),
                        str(det.get("prediction", "Immature")),
                        str(det.get("type", "unripe")),
                        float(det.get("confidence", 0.0)),
                        float(probs.get("Immature", 0.0)),
                        float(probs.get("Mature", 0.0)),
                        float(probs.get("Overmature", 0.0)),
                        now_ts,
                    ),
                )

    return int(session_id)


def get_analytics_summary_from_db() -> Dict[str, Any]:
    """Menghitung ringkasan analitik dashboard secara dinamis dari database MySQL."""
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT COALESCE(SUM(monitored_trees), 0) AS total_trees FROM garden_blocks"
            )
            tree_row = cur.fetchone()

            cur.execute(
                """
                SELECT
                    COALESCE(SUM(mature_count), 0) AS mature,
                    COALESCE(SUM(immature_count), 0) AS immature,
                    COALESCE(SUM(overmature_count), 0) AS overmature,
                    COALESCE(SUM(total_detected_regions), 0) AS total_pods
                FROM analysis_sessions
                """
            )
            agg_row = cur.fetchone()

    total_trees = int(tree_row["total_trees"]) if tree_row else 0
    mature = int(agg_row["mature"]) if agg_row else 0
    immature = int(agg_row["immature"]) if agg_row else 0
    overmature = int(agg_row["overmature"]) if agg_row else 0
    total_pods = mature + immature + overmature

    if total_pods > 0:
        pct_mature = round((mature / total_pods) * 100, 2)
        pct_immature = round((immature / total_pods) * 100, 2)
        pct_overmature = round((overmature / total_pods) * 100, 2)
    else:
        pct_mature = 0.0
        pct_immature = 0.0
        pct_overmature = 0.0

    harvest_readiness_score = round(pct_mature, 1)
    estimated_harvest_kg = round(mature * 1.5, 1)
    health_index = round(max(0.0, 100.0 - pct_overmature), 1) if total_pods > 0 else 100.0

    return {
        "timestamp": int(time.time()),
        "total_monitored_trees": total_trees,
        "total_detected_pods": total_pods,
        "counts": {
            "Mature": mature,
            "Immature": immature,
            "Overmature": overmature,
        },
        "percentages": {
            "Mature": pct_mature,
            "Immature": pct_immature,
            "Overmature": pct_overmature,
        },
        "harvest_readiness_score": harvest_readiness_score,
        "estimated_harvest_kg": estimated_harvest_kg,
        "health_index": health_index,
    }


def get_latest_camera_telemetry(camera_id: str) -> Dict[str, Any]:
    """Mengambil data telemetri & deteksi terbaru untuk kamera tertentu dari MySQL."""
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT status FROM cameras WHERE id = %s", (camera_id,))
            cam_row = cur.fetchone()
            cam_status = cam_row["status"] if cam_row else "online"

            cur.execute(
                """
                SELECT id, mature_count, immature_count, overmature_count, total_detected_regions
                FROM analysis_sessions
                WHERE camera_id = %s
                ORDER BY created_at DESC, id DESC
                LIMIT 1
                """,
                (camera_id,),
            )
            session_row = cur.fetchone()

            if not session_row:
                cur.execute(
                    """
                    SELECT id, mature_count, immature_count, overmature_count, total_detected_regions
                    FROM analysis_sessions
                    ORDER BY created_at DESC, id DESC
                    LIMIT 1
                    """
                )
                session_row = cur.fetchone()

            det_rows = []
            if session_row:
                cur.execute(
                    """
                    SELECT
                        id, box_x, box_y, box_width, box_height,
                        left_pct, top_pct, width_pct, height_pct,
                        prediction, type, confidence
                    FROM detections
                    WHERE session_id = %s
                    ORDER BY id ASC
                    """,
                    (session_row["id"],),
                )
                det_rows = cur.fetchall()

    detections = [
        {
            "id": idx + 1,
            "box": {
                "x": int(row["box_x"]),
                "y": int(row["box_y"]),
                "width": int(row["box_width"]),
                "height": int(row["box_height"]),
            },
            "box_normalized": {
                "left": row["left_pct"],
                "top": row["top_pct"],
                "width": row["width_pct"],
                "height": row["height_pct"],
            },
            "prediction": row["prediction"],
            "type": row["type"],
            "confidence": float(row["confidence"]),
        }
        for idx, row in enumerate(det_rows)
    ]

    if session_row:
        mature = int(session_row["mature_count"])
        immature = int(session_row["immature_count"])
        overmature = int(session_row["overmature_count"])
        total = mature + immature + overmature
    else:
        mature = immature = overmature = total = 0

    return {
        "timestamp": int(time.time()),
        "camera_id": camera_id,
        "status": cam_status,
        "summary": {
            "total": total,
            "mature": mature,
            "immature": immature,
            "overmature": overmature,
        },
        "detections": detections,
    }


def get_recent_analysis_sessions(limit: int = 20) -> List[Dict[str, Any]]:
    """Mengambil riwayat sesi analisis terbaru dari database MySQL."""
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    s.id,
                    s.camera_id,
                    c.name AS camera_name,
                    s.source_type,
                    s.filename,
                    s.image_width,
                    s.image_height,
                    s.total_detected_regions,
                    s.mature_count,
                    s.immature_count,
                    s.overmature_count,
                    s.created_at
                FROM analysis_sessions s
                LEFT JOIN cameras c ON s.camera_id = c.id
                ORDER BY s.created_at DESC, s.id DESC
                LIMIT %s
                """,
                (int(limit),),
            )
            rows = cur.fetchall()

    return [
        {
            "id": int(row["id"]),
            "camera_id": row["camera_id"],
            "camera_name": row["camera_name"],
            "source_type": row["source_type"],
            "filename": row["filename"],
            "image_width": int(row["image_width"]),
            "image_height": int(row["image_height"]),
            "total_detected_regions": int(row["total_detected_regions"]),
            "mature_count": int(row["mature_count"]),
            "immature_count": int(row["immature_count"]),
            "overmature_count": int(row["overmature_count"]),
            "created_at": int(row["created_at"]),
        }
        for row in rows
    ]
