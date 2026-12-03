"""Explicitly scoped write test. Creates and drops its own randomly named schema only."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from io import BytesIO
import json
import os
from pathlib import Path
import secrets
import socket
import sys
from threading import Thread
import time
from unittest.mock import patch
from urllib.request import Request, urlopen

import pymysql
import uvicorn

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from backend import database as db
from backend.test_phase6c import fixture


def exercise_http(main, photo):
    from backend.detection_integrity import PendingResults
    from PIL import Image

    image = main.decode_image(photo.read_bytes())
    image.thumbnail((500, 500), Image.Resampling.LANCZOS)
    buf = BytesIO()
    image.crop((244, 0, 500, 256)).save(buf, "PNG")
    boundary = "kaora-fixture-" + secrets.token_hex(12)
    multipart = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="fixture.png"'
        "\r\nContent-Type: image/png\r\n\r\n"
    ).encode() + buf.getvalue() + f"\r\n--{boundary}--\r\n".encode()

    with socket.socket() as listener, patch.dict(os.environ, KAORA_ENABLE_PERSISTENCE="1"):
        listener.bind(("127.0.0.1", 0))
        origin = f"http://127.0.0.1:{listener.getsockname()[1]}"
        server = uvicorn.Server(uvicorn.Config(main.app, log_level="warning", lifespan="off"))
        worker = Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        worker.start()
        try:
            for _ in range(100):
                if server.started:
                    break
                if not worker.is_alive():
                    raise RuntimeError("Server HTTP uji berhenti saat startup.")
                time.sleep(0.05)
            if not server.started:
                raise RuntimeError("Server HTTP uji belum siap.")

            def request(path, body=None, content_type="application/json"):
                headers = {"Content-Type": content_type} if body is not None else {}
                with urlopen(Request(origin + path, data=body, headers=headers), timeout=45) as response:
                    return json.load(response)

            accepted = request("/api/v1/cctv/snapshot?camera_id=cam&crop_size=256", multipart,
                               f"multipart/form-data; boundary={boundary}")["analysis"]
            assert accepted["save_eligible"] and accepted["persistence_available"]
            assert request("/api/v1/analytics/summary")["total_sessions"] == 3
            payload = json.dumps({"result_id": accepted["result_id"]}).encode()
            saved = request("/api/v1/results/save", payload)
            with patch.object(main, "pending_results", PendingResults()):
                assert request("/api/v1/results/save", payload) == saved
            summary = request("/api/v1/analytics/summary")
            assert summary["total_sessions"] == 4
            assert summary["total_detected_pods"] == 9 + accepted["total_detected_regions"]
            assert request("/api/v1/analytics/history?limit=1&saved_only=true")[0]["id"] == saved["session_id"]
        finally:
            server.should_exit = True
            worker.join(timeout=10)
    print("PASS HTTP snapshot asli, simpan, analitik, riwayat dan replay tanpa cache.")


def test():
    if sys.argv[1:] != ["--isolated"]:
        raise SystemExit("Gunakan --isolated untuk menguji pada skema uji baru.")
    schema = "kaora_phase6c_test_" + secrets.token_hex(8)
    config = db.get_db_config()
    config.pop("database")
    try:
        admin = pymysql.connect(**config, autocommit=True, connect_timeout=3)
    except pymysql.MySQLError as exc:
        print(f"BLOCKED koneksi MySQL ({exc.args[0]}). Skema uji belum dibuat.")
        return 2
    previous_name = os.environ.get("DB_NAME")
    created = False
    try:
        with admin.cursor() as cursor:
            cursor.execute(f"CREATE DATABASE `{schema}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")
            created = True
        os.environ["DB_NAME"] = schema
        db.init_db()
        assert db.get_analytics_summary_from_db()["total_sessions"] == 0  # pre-migration reads
        with db.get_db() as conn, conn.cursor() as cur:
            cur.execute((ROOT / "backend/migrations/phase6c_result_key.sql").read_text(encoding="utf8"))
            cur.execute("INSERT INTO garden_blocks (id,name,monitored_trees,created_at) VALUES ('T','Blok uji',5,0)")
            cur.execute("INSERT INTO cameras (id,name,block_id,location,created_at,updated_at) VALUES ('cam','Fixture','T','Fixture',0,0)")
            cur.execute("INSERT INTO analysis_sessions (source_type,created_at,total_detected_regions,mature_count) VALUES ('seeded',0,10,10),('upload',0,0,0)")
        db.persistence_schema_ready()
        before = db.get_analytics_summary_from_db()
        assert before["legacy_sessions"] == 1 and before["total_sessions"] == 0
        assert before["health_index"] is None and before["estimated_harvest_kg"] is None
        assert before["harvest_readiness_score"] is None and before["classifier_confidence"]["average"] is None
        assert db.get_recent_analysis_sessions()[0]["provenance"] == "legacy"

        result_id = secrets.token_urlsafe(24)
        with ThreadPoolExecutor(max_workers=4) as pool:
            ids = list(pool.map(lambda _: db.save_analysis_session(fixture(), "cam", "snapshot", result_id=result_id), range(4)))
        assert len(set(ids)) == 1 and db.find_saved_result(result_id) == ids[0]
        second = db.save_analysis_session(fixture(), None, "upload", result_id=secrets.token_urlsafe(24))
        with db.get_db() as conn, conn.cursor() as cur:
            cur.execute("""SELECT s.id, s.camera_id, s.total_detected_regions, s.mature_count,
                            s.immature_count,s.overmature_count,COUNT(d.id) AS details
                            FROM analysis_sessions s JOIN detections d ON d.session_id=s.id
                            GROUP BY s.id,s.camera_id,s.total_detected_regions,s.mature_count,s.immature_count,s.overmature_count
                            ORDER BY s.id""")
            rows = cur.fetchall()
            assert len(rows) == 2 and rows[0]["camera_id"] == "cam" and rows[1]["camera_id"] is None
            assert all(r["details"] == r["total_detected_regions"] ==
                       r["mature_count"] + r["immature_count"] + r["overmature_count"] == 3 for r in rows)
            cur.execute("ALTER TABLE detections ADD CONSTRAINT test_reject_x CHECK (box_x <> 99)")
        result = fixture()
        result["detections"][1]["box"]["x"] = 99
        retry_id = secrets.token_urlsafe(24)
        try:
            db.save_analysis_session(result, None, "upload", result_id=retry_id)
        except pymysql.MySQLError:
            pass
        else:
            raise AssertionError("Constraint test did not cause rollback")
        assert db.find_saved_result(retry_id) is None
        assert db.get_analytics_summary_from_db()["total_sessions"] == 2
        recovered = db.save_analysis_session(fixture(), None, "upload", result_id=retry_id)
        summary = db.get_analytics_summary_from_db()
        assert summary["total_sessions"] == 3 and summary["total_detected_pods"] == 9
        assert summary["counts"] == {"Immature": 3, "Mature": 3, "Overmature": 3}
        assert summary["classifier_confidence"] == {"average": 90.0, "samples": 9}
        assert {b["id"] for b in summary["blocks"]} == {"T", None}
        assert [r["id"] for r in db.get_recent_analysis_sessions(2, saved_only=True)] == [recovered, second]
        for period in ("24h", "7d", "30d", "6m"):
            assert sum(bucket["sessions"] for bucket in db.get_detection_trend(period)["trend"]) == 3
        wita = timezone(timedelta(hours=8))
        midnight = datetime.now(wita).replace(hour=0, minute=0, second=0, microsecond=0)
        with db.get_db() as conn, conn.cursor() as cur:
            cur.execute("UPDATE analysis_sessions SET created_at=%s WHERE id=%s", (int(midnight.timestamp()) - 1, second))
            cur.execute("UPDATE analysis_sessions SET created_at=%s WHERE id=%s", (int(midnight.timestamp()), recovered))
        buckets = db.get_detection_trend("7d", now=midnight + timedelta(hours=1))["trend"]
        assert buckets[-2]["sessions"] == 1 and buckets[-1]["sessions"] >= 1
        print("PASS MySQL terisolasi: agregasi, konkurensi, replay, rollback, retry, riwayat dan WITA.")
        from backend.test_phase6 import PHOTO
        if PHOTO.is_file():
            from backend import main
            exercise_http(main, PHOTO)
        else:
            print("SKIP inferensi asli terisolasi: foto uji tidak ditemukan.")
        return 0
    finally:
        if previous_name is None:
            os.environ.pop("DB_NAME", None)
        else:
            os.environ["DB_NAME"] = previous_name
        try:
            if created:
                with admin.cursor() as cursor:
                    cursor.execute(f"DROP DATABASE `{schema}`")
        finally:
            admin.close()


if __name__ == "__main__":
    raise SystemExit(test())
