import hashlib
import os
import time
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import pymysql
from dotenv import load_dotenv

try:
    from backend.detection_integrity import InvalidDetection, validate_detection
except ImportError:
    from detection_integrity import InvalidDetection, validate_detection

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


def probe_database() -> None:
    """Check access to the configured schema without initialization or writes."""
    connection = pymysql.connect(**get_db_config(), connect_timeout=2, read_timeout=2, write_timeout=2)
    try:
        connection.ping(reconnect=False)
    finally:
        connection.close()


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
        connect_timeout=3,
        read_timeout=8,
        write_timeout=8,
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
            "status_kind": "inventory",
            "updated_at": int(row["updated_at"]),
        }
        for row in rows
    ]


class PersistenceSchemaUnavailable(RuntimeError):
    pass


def result_key_available(cursor):
    cursor.execute(
        """SELECT 1 FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'analysis_sessions'
             AND COLUMN_NAME = 'result_key'"""
    )
    return cursor.fetchone() is not None


def require_persistence_schema(cursor):
    cursor.execute(
        """SELECT INDEX_NAME FROM information_schema.STATISTICS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'analysis_sessions'
           GROUP BY INDEX_NAME
           HAVING COUNT(*) = 1 AND MAX(NON_UNIQUE) = 0 AND MAX(COLUMN_NAME) = 'result_key'
              AND MAX(SUB_PART) IS NULL"""
    )
    if not cursor.fetchone() or not result_key_available(cursor):
        raise PersistenceSchemaUnavailable()
    cursor.execute(
        """SELECT COUNT(*) AS transactional_tables FROM information_schema.TABLES
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('analysis_sessions', 'detections')
             AND ENGINE = 'InnoDB'"""
    )
    if cursor.fetchone()["transactional_tables"] != 2:
        raise PersistenceSchemaUnavailable()


def persistence_schema_ready():
    with get_db() as conn, conn.cursor() as cur:
        require_persistence_schema(cur)


def result_key(result_id):
    return hashlib.sha256(result_id.encode("ascii")).hexdigest()


def find_saved_result(result_id):
    with get_db() as conn, conn.cursor() as cur:
        require_persistence_schema(cur)
        cur.execute("SELECT id FROM analysis_sessions WHERE result_key = %s", (result_key(result_id),))
        existing = cur.fetchone()
    return int(existing["id"]) if existing else None


def save_analysis_session(result, camera_id, source_type, *, result_id):
    filename, w, h, raw, counts, details = validate_detection(result, source_type, camera_id)
    now = int(time.time())
    try:
        with get_db() as conn, conn.cursor() as cur:
            require_persistence_schema(cur)
            if camera_id is not None:
                cur.execute("SELECT id FROM cameras WHERE id = %s FOR UPDATE", (camera_id,))
                if not cur.fetchone():
                    raise InvalidDetection("Kamera terkait tidak terdaftar.")
            cur.execute(
                """INSERT INTO analysis_sessions (
                    result_key, camera_id, source_type, filename, image_width, image_height,
                    raw_candidate_boxes, total_detected_regions, mature_count, immature_count,
                    overmature_count, created_at
                ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                (result_key(result_id), camera_id, source_type, filename, w, h, raw, len(details),
                 counts["Mature"], counts["Immature"], counts["Overmature"], now),
            )
            session_id = cur.lastrowid
            cur.executemany(
                """INSERT INTO detections (
                    session_id, box_x, box_y, box_width, box_height, left_pct, top_pct, width_pct, height_pct,
                    prediction, type, confidence, prob_immature, prob_mature, prob_overmature, created_at
                ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                [(session_id, *detail, now) for detail in details],
            )
            if cur.rowcount != len(details):
                raise RuntimeError("Jumlah detail yang ditulis tidak sesuai.")
    except pymysql.err.IntegrityError as exc:
        if exc.args[0] == 1062:
            existing = find_saved_result(result_id)
            if existing is not None:
                return existing
        raise
    return int(session_id)


def saved_condition(cursor):
    return "s.result_key IS NOT NULL" if result_key_available(cursor) else "FALSE"


def get_analytics_summary_from_db() -> Dict[str, Any]:
    """Menghitung ringkasan analitik dashboard secara dinamis dari database MySQL."""
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT COALESCE(SUM(monitored_trees), 0) AS total_trees FROM garden_blocks"
            )
            tree_row = cur.fetchone()

            saved = saved_condition(cur)
            cur.execute(
                f"""
                SELECT
                    COALESCE(SUM(mature_count), 0) AS mature,
                    COALESCE(SUM(immature_count), 0) AS immature,
                    COALESCE(SUM(overmature_count), 0) AS overmature,
                    COUNT(*) AS total_sessions
                FROM analysis_sessions s
                WHERE s.source_type <> 'seeded' AND {saved}
                """
            )
            agg_row = cur.fetchone()
            cur.execute(f"SELECT COUNT(*) AS legacy FROM analysis_sessions s WHERE s.source_type <> 'seeded' AND NOT ({saved})")
            legacy = int(cur.fetchone()["legacy"])

            cur.execute(
                f"""
                SELECT b.id, b.name, SUM(s.mature_count) AS mature,
                       SUM(s.immature_count) AS immature, SUM(s.overmature_count) AS overmature
                FROM analysis_sessions s
                LEFT JOIN cameras c ON s.camera_id = c.id
                LEFT JOIN garden_blocks b ON c.block_id = b.id
                WHERE s.source_type <> 'seeded' AND {saved}
                GROUP BY b.id, b.name
                ORDER BY b.id IS NULL, b.id
                """
            )
            blocks = [
                {"id": row["id"], "name": row["name"], "counts": maturity_counts(row)}
                for row in cur.fetchall()
            ]
            cur.execute(
                f"""
                SELECT AVG(d.confidence) AS average, COUNT(*) AS samples
                FROM detections d
                JOIN analysis_sessions s ON s.id = d.session_id
                WHERE s.source_type <> 'seeded' AND {saved} AND d.confidence BETWEEN 0 AND 100
                """
            )
            confidence = cur.fetchone()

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

    harvest_readiness_score = round(pct_mature, 1) if total_pods else None

    return {
        "timestamp": int(time.time()),
        "total_monitored_trees": total_trees,
        "tree_inventory_kind": "configured",
        "legacy_sessions": legacy,
        "total_detected_pods": total_pods,
        "total_sessions": int(agg_row["total_sessions"]),
        "blocks": blocks,
        "classifier_confidence": {
            "average": float(confidence["average"]) if confidence["average"] is not None else None,
            "samples": int(confidence["samples"]),
        },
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
        "estimated_harvest_kg": None,
        "health_index": None,
    }


def maturity_counts(row):
    return {name: int(row.get(name.lower(), 0)) for name in ("Mature", "Immature", "Overmature")}


def get_detection_trend(period: str, *, now=None) -> Dict[str, Any]:
    """Agregasi tren dari seluruh sesi tersimpan pada rentang waktu yang dipilih."""
    offset = 8 * 3600
    local_tz = timezone(timedelta(seconds=offset))
    now = now.astimezone(local_tz) if now is not None else datetime.now(local_tz)
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    step = timedelta(hours=3) if period == "24h" else timedelta(days=1)
    if period == "24h":
        current = today.replace(hour=now.hour - now.hour % 3)
        cutoff = now - timedelta(hours=24)
        start = current - 8 * step
    elif period == "6m":
        year, month = divmod(today.year * 12 + today.month - 1 - 5, 12)
        start = today.replace(year=year, month=month + 1, day=1)
        current = today
    else:
        current = today
        start = today - (6 if period == "7d" else 29) * step

    seconds = int(step.total_seconds())
    with get_db() as conn:
        with conn.cursor() as cur:
            saved = saved_condition(cur)
            cur.execute(
                f"""
                SELECT ((created_at + %s) DIV %s) * %s - %s AS bucket,
                       SUM(mature_count) AS mature, SUM(immature_count) AS immature,
                       SUM(overmature_count) AS overmature, COUNT(*) AS sessions
                FROM analysis_sessions s
                WHERE created_at >= %s AND created_at <= %s AND s.source_type <> 'seeded' AND {saved}
                GROUP BY bucket
                """,
                (offset, seconds, seconds, offset,
                 int((cutoff if period == "24h" else start).timestamp()), int(now.timestamp())),
            )
            rows = {int(row["bucket"]): row for row in cur.fetchall()}

    trend = {}
    cursor = start
    while cursor <= current:
        bucket = cursor.replace(day=1) if period == "6m" else cursor
        item = trend.setdefault(bucket, {"bucket": bucket.isoformat(), "counts": maturity_counts({}), "sessions": 0})
        row = rows.get(int(cursor.timestamp()), {})
        for name, count in maturity_counts(row).items():
            item["counts"][name] += count
        item["sessions"] += int(row.get("sessions", 0))
        cursor += step
    return {"time_zone": "Asia/Makassar", "trend": list(trend.values())}


def get_latest_camera_telemetry(camera_id: str) -> Dict[str, Any]:
    """Mengambil data telemetri & deteksi terbaru untuk kamera tertentu dari MySQL."""
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT status FROM cameras WHERE id = %s", (camera_id,))
            cam_row = cur.fetchone()
            cam_status = cam_row["status"] if cam_row else "unknown"
            saved = saved_condition(cur)

            cur.execute(
                f"""
                SELECT id, mature_count, immature_count, overmature_count, total_detected_regions
                FROM analysis_sessions s
                WHERE camera_id = %s AND s.source_type <> 'seeded' AND {saved}
                ORDER BY created_at DESC, id DESC
                LIMIT 1
                """,
                (camera_id,),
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
        "status_kind": "inventory",
        "summary": {
            "total": total,
            "mature": mature,
            "immature": immature,
            "overmature": overmature,
        },
        "detections": detections,
    }


def get_recent_analysis_sessions(limit: int = 20, *, saved_only=False) -> List[Dict[str, Any]]:
    """Mengambil riwayat sesi analisis terbaru dari database MySQL."""
    with get_db() as conn:
        with conn.cursor() as cur:
            saved = saved_condition(cur)
            cur.execute(
                f"""
                SELECT
                    s.id,
                    s.camera_id,
                    c.name AS camera_name,
                    b.name AS block_name,
                    s.source_type,
                    CASE WHEN {saved} THEN 'saved' ELSE 'legacy' END AS provenance,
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
                LEFT JOIN garden_blocks b ON c.block_id = b.id
                WHERE s.source_type <> 'seeded' AND (NOT %s OR {saved})
                ORDER BY s.created_at DESC, s.id DESC
                LIMIT %s
                """,
                (saved_only, int(limit)),
            )
            rows = cur.fetchall()

    return [
        {
            "id": int(row["id"]),
            "camera_id": row["camera_id"],
            "camera_name": row["camera_name"],
            "block_name": row["block_name"],
            "source_type": row["source_type"],
            "provenance": row["provenance"],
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
