import os
import sqlite3
import time
from contextlib import contextmanager
from typing import Any, Dict, List, Optional

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB_PATH = os.path.join(BASE_DIR, "cocoa_monitor.db")
SCHEMA_PATH = os.path.join(BASE_DIR, "schema.sql")


def get_db_path() -> str:
    return os.environ.get("COCOA_DB_PATH", DEFAULT_DB_PATH)


@contextmanager
def get_db():
    conn = sqlite3.connect(get_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    """Membuat tabel database dari schema.sql jika belum tersedia."""
    with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
        schema_sql = f.read()

    with get_db() as conn:
        conn.executescript(schema_sql)


def get_all_cameras() -> List[Dict[str, Any]]:
    """Mengambil seluruh daftar kamera terdaftar dari database."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT id, name, block_id, location, status, updated_at
            FROM cameras
            ORDER BY CASE WHEN id = 'device' THEN 1 ELSE 0 END, id ASC
            """
        ).fetchall()
    return [dict(row) for row in rows]


def save_analysis_session(
    result: Dict[str, Any],
    camera_id: Optional[str] = None,
    source_type: str = "upload",
    filename: Optional[str] = None,
) -> int:
    """Menyimpan hasil deteksi AI (sesi dan setiap bounding box) ke database."""
    now_ts = int(time.time())
    counts = result.get("counts", {})
    image_size = result.get("image_size", {})
    detections = result.get("detections", [])

    with get_db() as conn:
        # Pastikan camera_id valid jika diberikan; jika tidak ada di tabel cameras, set NULL
        resolved_camera_id = None
        if camera_id:
            cam_exists = conn.execute(
                "SELECT 1 FROM cameras WHERE id = ?", (camera_id,)
            ).fetchone()
            if cam_exists:
                resolved_camera_id = camera_id

        cursor = conn.execute(
            """
            INSERT INTO analysis_sessions (
                camera_id, source_type, filename,
                image_width, image_height,
                raw_candidate_boxes, total_detected_regions,
                mature_count, immature_count, overmature_count,
                created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        session_id = cursor.lastrowid

        for det in detections:
            box = det.get("box", {})
            norm = det.get("box_normalized", {})
            probs = det.get("probabilities", {})
            conn.execute(
                """
                INSERT INTO detections (
                    session_id,
                    box_x, box_y, box_width, box_height,
                    left_pct, top_pct, width_pct, height_pct,
                    prediction, type, confidence,
                    prob_immature, prob_mature, prob_overmature,
                    created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
    """Menghitung ringkasan analitik dashboard secara dinamis dari database."""
    with get_db() as conn:
        tree_row = conn.execute(
            "SELECT COALESCE(SUM(monitored_trees), 0) AS total_trees FROM garden_blocks"
        ).fetchone()
        agg_row = conn.execute(
            """
            SELECT
                COALESCE(SUM(mature_count), 0) AS mature,
                COALESCE(SUM(immature_count), 0) AS immature,
                COALESCE(SUM(overmature_count), 0) AS overmature,
                COALESCE(SUM(total_detected_regions), 0) AS total_pods
            FROM analysis_sessions
            """
        ).fetchone()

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
    """Mengambil data telemetri & deteksi terbaru untuk kamera tertentu dari database."""
    with get_db() as conn:
        cam_row = conn.execute(
            "SELECT status FROM cameras WHERE id = ?", (camera_id,)
        ).fetchone()
        cam_status = cam_row["status"] if cam_row else "online"

        session_row = conn.execute(
            """
            SELECT id, mature_count, immature_count, overmature_count, total_detected_regions
            FROM analysis_sessions
            WHERE camera_id = ?
            ORDER BY created_at DESC, id DESC
            LIMIT 1
            """,
            (camera_id,),
        ).fetchone()

        if not session_row:
            session_row = conn.execute(
                """
                SELECT id, mature_count, immature_count, overmature_count, total_detected_regions
                FROM analysis_sessions
                ORDER BY created_at DESC, id DESC
                LIMIT 1
                """
            ).fetchone()

        det_rows = []
        if session_row:
            det_rows = conn.execute(
                """
                SELECT
                    id, box_x, box_y, box_width, box_height,
                    left_pct, top_pct, width_pct, height_pct,
                    prediction, type, confidence
                FROM detections
                WHERE session_id = ?
                ORDER BY id ASC
                """,
                (session_row["id"],),
            ).fetchall()

    detections = [
        {
            "id": idx + 1,
            "box": {
                "x": row["box_x"],
                "y": row["box_y"],
                "width": row["box_width"],
                "height": row["box_height"],
            },
            "box_normalized": {
                "left": row["left_pct"],
                "top": row["top_pct"],
                "width": row["width_pct"],
                "height": row["height_pct"],
            },
            "prediction": row["prediction"],
            "type": row["type"],
            "confidence": row["confidence"],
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
    """Mengambil riwayat sesi analisis terbaru dari database."""
    with get_db() as conn:
        rows = conn.execute(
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
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [dict(row) for row in rows]
