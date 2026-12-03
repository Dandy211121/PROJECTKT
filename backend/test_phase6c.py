import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from pymysql.err import OperationalError
from pydantic import ValidationError

from backend.detection_integrity import InvalidDetection, PendingResults, SaveRequest, validate_detection


def fixture():
    # Synthetic candidate for storage regression only.
    return {
        "analysis_mode": "sliding_window", "result_validity": "ACCEPTED_DETECTIONS",
        "save_eligible": True, "filename": "fixture.jpg",
        "image_size": {"width": 640, "height": 480}, "raw_candidate_boxes": 3,
        "total_detected_regions": 100, "counts": {"Mature": 100},
        "detections": [
            {"box": {"x": x, "y": 25, "width": 75, "height": 50}, "prediction": label,
             "confidence": 90, "probabilities": {"Immature": 5, "Mature": 90, "Overmature": 5}}
            for x, label in [(10, "Immature"), (15, "Mature"), (20, "Overmature")]
        ],
    }


class ResultValidationTest(unittest.TestCase):
    def test_counts_and_percentages_derived(self):
        _, _, _, raw, counts, details = validate_detection(fixture(), "upload", None)
        self.assertEqual(raw, 3)
        self.assertEqual(counts, dict.fromkeys(("Immature", "Mature", "Overmature"), 1))
        self.assertEqual(len(details), 3)
        self.assertEqual(details[0][4:8], ("1.56%", "5.21%", "11.72%", "10.42%"))

    def test_invalid_results(self):
        mutations = (
            lambda f: f.update(save_eligible=False),
            lambda f: f.update(detections=[]),
            lambda f: f["image_size"].update(width=0),
            lambda f: f["detections"][0]["box"].update(x=600),
            lambda f: f["detections"][0].update(confidence=float("nan")),
            lambda f: f["detections"][0].update(prediction="other"),
        )
        for mutate in mutations:
            result = fixture()
            mutate(result)
            with self.subTest(mutation=mutate), self.assertRaises(InvalidDetection):
                validate_detection(result, "upload", None)
        with self.assertRaises(InvalidDetection):
            validate_detection(fixture(), "seeded", None)

    def test_request_rejects_predictions_and_bad_token(self):
        with self.assertRaises(ValidationError):
            SaveRequest(result_id="A" * 32, prediction="Mature")
        with self.assertRaises(ValidationError):
            SaveRequest(result_id="invalid")


class EndpointTest(unittest.TestCase):
    def test_default_gate_expiration_and_recovery(self):
        from backend import main
        clock = [10]
        pending = PendingResults(clock=lambda: clock[0])
        token = pending.issue(fixture(), "snapshot", None)
        request = SaveRequest(result_id=token)
        with patch.object(main, "pending_results", pending), patch.dict(main.database_status, status="ready"):
            with patch.dict(os.environ, KAORA_ENABLE_PERSISTENCE="0"), self.assertRaises(HTTPException) as disabled:
                main.save_detection_result(request)
            self.assertEqual(disabled.exception.status_code, 409)
            with (patch.dict(os.environ, KAORA_ENABLE_PERSISTENCE="1"),
                  patch.object(main, "pipeline_ready", return_value=True),
                  patch.object(main, "find_saved_result", side_effect=[OperationalError(2003, "test"), None, 40, None]),
                  patch.object(main, "save_analysis_session", return_value=40) as write):
                with self.assertRaises(HTTPException) as unavailable:
                    main.save_detection_result(request)
                self.assertEqual(unavailable.exception.status_code, 503)
                self.assertEqual(main.save_detection_result(request), {"session_id": 40})
                clock[0] += 901
                self.assertEqual(main.save_detection_result(request), {"session_id": 40})
                self.assertEqual(write.call_count, 1)
                with self.assertRaises(HTTPException) as expired:
                    main.save_detection_result(request)
                self.assertEqual(expired.exception.status_code, 404)

    def test_read_retry_ignores_stale_status(self):
        from backend import main
        with patch.dict(main.database_status, status="unavailable"):
            with patch.object(main, "get_all_cameras", side_effect=[OperationalError(2003, "test"), []]):
                with self.assertRaises(HTTPException) as error:
                    main.get_cctv_cameras()
                self.assertEqual(error.exception.status_code, 503)
                self.assertEqual(main.get_cctv_cameras(), [])
                self.assertEqual(main.database_status["status"], "ready")


class AnalyticsQueryTest(unittest.TestCase):
    def test_metrics_and_legacy_without_mysql_socket(self):
        from backend import database

        con = sqlite3.connect(":memory:")
        con.row_factory = lambda cursor, values: dict(zip((d[0] for d in cursor.description), values))
        self.addCleanup(con.close)
        now = datetime.fromisoformat("2026-12-03T01:00:00+08:00")
        ts = int(now.timestamp())
        con.executescript(f"""
            CREATE TABLE garden_blocks(id TEXT, name TEXT, monitored_trees INT);
            CREATE TABLE cameras(id TEXT, name TEXT, block_id TEXT);
            CREATE TABLE detections(session_id INT, confidence REAL);
            CREATE TABLE analysis_sessions(id INT, camera_id TEXT, source_type TEXT, result_key TEXT,
                filename TEXT, image_width INT, image_height INT, total_detected_regions INT,
                mature_count INT, immature_count INT, overmature_count INT, created_at INT);
            INSERT INTO garden_blocks VALUES ('A','Uji',14);
            INSERT INTO cameras VALUES ('cam','Uji','A');
            INSERT INTO analysis_sessions VALUES
                (1,'cam','seeded',NULL,NULL,640,480,51,51,0,0,{ts}),
                (2,NULL,'upload',NULL,NULL,640,480,0,0,0,0,{ts}),
                (3,'cam','snapshot','one',NULL,640,480,2,1,1,0,{ts-3601}),
                (4,NULL,'upload','two',NULL,640,480,1,0,0,1,{ts-3600});
            INSERT INTO detections VALUES (1,100),(3,90),(3,80),(4,70);
        """)

        class SqlCompatibleCursor:
            def execute(self, sql, params=()):
                self.result = con.execute(sql.replace("%s", "?").replace(" DIV ", " / "), params)

            def fetchone(self):
                return self.result.fetchone()

            def fetchall(self):
                return self.result.fetchall()

        @contextmanager
        def compat_cursor():
            yield SqlCompatibleCursor()

        @contextmanager
        def get_db():
            yield type("ReadFixture", (), {"cursor": staticmethod(compat_cursor)})()

        with patch.object(database, "get_db", get_db), patch.object(database, "result_key_available", return_value=True):
            summary = database.get_analytics_summary_from_db()
            self.assertEqual(summary["legacy_sessions"], 1)
            self.assertEqual(summary["total_sessions"], 2)
            self.assertEqual(summary["total_detected_pods"], 3)
            self.assertEqual(summary["classifier_confidence"], {"average": 80.0, "samples": 3})
            self.assertEqual(summary["tree_inventory_kind"], "configured")
            self.assertIsNone(summary["health_index"])
            self.assertIsNone(summary["estimated_harvest_kg"])
            self.assertEqual({row["id"] for row in summary["blocks"]}, {"A", None})
            self.assertEqual([row["id"] for row in database.get_recent_analysis_sessions(saved_only=True)], [4, 3])
            self.assertEqual([row["id"] for row in database.get_recent_analysis_sessions()], [2, 4, 3])
            for period in ("24h", "7d", "30d", "6m"):
                trend = database.get_detection_trend(period, now=now)["trend"]
                self.assertEqual(sum(row["sessions"] for row in trend), 2)
                if period != "6m":
                    self.assertEqual([row["sessions"] for row in trend[-2:]], [1, 1])
            con.execute("DELETE FROM analysis_sessions WHERE result_key IS NOT NULL")
            empty = database.get_analytics_summary_from_db()
            self.assertIsNone(empty["harvest_readiness_score"])
            self.assertIsNone(empty["classifier_confidence"]["average"])
