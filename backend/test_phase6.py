import copy
from contextlib import closing
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import numpy as np
import torch
from fastapi import HTTPException, UploadFile
from PIL import Image
from pydantic import ValidationError

torch.set_num_threads(2)
from backend import main
from backend.centroid_io import read_centroids
from backend.detection_integrity import PendingResults, SaveRequest, validate_detection
from backend.sliding_window import evaluate_windows, window_geometry

PHOTO = Path(__file__).resolve().parents[2] / "Kaora-App/backend/storage/uploads/2026/11/26/551c8f7f-76e1-4b17-8558-ef6210a21db9.jpg"


def finish(operation):
    with closing(operation):
        try:
            operation.send(None)
        except StopIteration as done:
            return done.value
    raise AssertionError("Endpoint attempted asynchronous socket I/O")


class Phase6Test(unittest.TestCase):
    def test_window_geometry_and_edges(self):
        for width, height in ((900, 510), (210, 802), (80, 80), (1, 45), (300, 150)):
            rows = list(window_geometry(width, height, 280, 99))
            self.assertEqual(len(rows), len(set(rows)))
            self.assertTrue(all(0 <= x <= width - size and 0 <= y <= height - size for x, y, size in rows))
            for size in {size for _, _, size in rows}:
                self.assertIn((0, 0, size), rows)
                self.assertIn((width - size, height - size, size), rows)
            if width * height < 1000:
                self.assertEqual(len(rows), max(width, height))

    def test_model_paths_and_real_probes(self):
        status = main.get_model_status()
        self.assertTrue(status["ready_for_inference"])
        self.assertTrue(status["centroids_ready"])
        self.assertEqual(main.class_names, ["Immature", "Mature", "Overmature"])
        tensor = main.transform(Image.new("RGB", (60, 44)))
        self.assertEqual(tuple(tensor.shape), (3, 505, 505))
        for name in ("resnet18", "efficientnet_b0"):
            self.assertTrue(status["ensemble"][name]["forward_pass"])
        self.assertNotIn("backend.cocoa_verifier", __import__("sys").modules)

    def test_missing_and_corrupt_checkpoint_fail_closed(self):
        status = copy.deepcopy(main.ensemble_status)
        with TemporaryDirectory() as directory, patch.object(main, "ensemble_status", status):
            broken = Path(directory) / "bad.pth"
            broken.write_bytes(b"invalid checkpoint")
            with patch.object(main, "RESNET_CHECKPOINT", str(broken)), patch.object(main, "EFFNET_CHECKPOINT", str(broken.with_name("absent.pth"))):
                self.assertEqual(main.load_ensemble_models(), (None, None))
                self.assertFalse(main.pipeline_ready())
                with self.assertRaises(HTTPException) as blocked:
                    main.require_pipeline()
                self.assertEqual(blocked.exception.status_code, 503)

    def test_legacy_and_invalid_centroids(self):
        for dim, centroid in ((512, main.centroids_res), (1280, main.centroids_eff)):
            self.assertEqual(centroid.shape, (3, dim))
            torch.testing.assert_close(centroid.norm(dim=1), torch.ones(3, device=main.device))
        with TemporaryDirectory() as directory:
            filename = Path(directory) / "invalid.npy"
            np.save(filename, {"other": np.zeros(3)})
            with self.assertRaisesRegex(ValueError, "Hash"):
                read_centroids(filename, main.class_names, 512)
            np.save(filename, np.zeros((3, 512), dtype=np.float32))
            with self.assertRaisesRegex(ValueError, "nol"):
                read_centroids(filename, main.class_names, 512)

    def test_vectorized_threshold_funnel(self):
        image = Image.fromarray(np.tile(np.array([0, 255] * 10, dtype=np.uint8), (4, 1))).convert("RGB")
        logits_res = torch.tensor([[1., 0., 0.], [4., 0., 0.], [3., 2.8, 0.], [6., 0., 0.], [6., 0., 0.]])
        logits_eff = logits_res.clone()
        logits_eff[1] = torch.tensor([0., 4., 0.])
        features = torch.tensor([[1., 0.]] * 3 + [[-1., 0.], [1., 0.]])
        centers = torch.tensor([[1., 0.]] * 3)
        accepted, funnel, rows, _ = evaluate_windows(
            image, [(x, 0, 4) for x in range(0, 20, 4)], lambda _: torch.zeros(3, 4, 4),
            lambda _: (logits_res, features, logits_eff, features), (centers, centers),
            (2.5, 0.75, 0.65, 0.25), 5, True,
        )
        self.assertEqual([row["rejection_stage"] for row in rows],
                         ["MIN_LOGIT", "CLASS_AGREEMENT", "CONFIDENCE", "SIMILARITY", "PRE_NMS"])
        self.assertEqual([row[3] for row in accepted], [5])
        self.assertEqual(funnel["model_batches"], 1)

    def test_nms_and_zero_candidates(self):
        self.assertEqual(main.compute_iou([0, 0, 4, 4], [0, 0, 4, 4]), 1)
        rows = [{"box_xyxy": [0, 0, 4, 4], "confidence": 91},
                {"box_xyxy": [0, 0, 4, 4], "confidence": 80},
                {"box_xyxy": [5, 5, 9, 9], "confidence": 85}]
        self.assertEqual([row["confidence"] for row in main.apply_nms(rows)], [91, 85])
        result = main.run_sliding_window_detection(Image.new("RGB", (460, 190)), include_diagnostics=True)
        self.assertEqual(result["total_detected_regions"], 0)
        self.assertEqual(result["diagnostics"]["funnel"]["model_batches"], 0)
        self.assertFalse(main.describe_detection(result, "upload", None, "plain.png")["save_eligible"])

    def test_calibration_and_decode(self):
        image = Image.new("RGB", (500, 400))
        self.assertEqual(main.calibrated_crop_size(image, (0.2, 0.25, 0.4, 0.25)), 141)
        for coordinates in ((0.9, 0, 0.3, 0.2), (0.1, None, None, None), (0, 0, 0, 0)):
            with self.assertRaises(HTTPException) as error:
                main.calibrated_crop_size(image, coordinates)
            self.assertEqual(error.exception.status_code, 422)
        with self.assertRaises(HTTPException) as error:
            main.decode_image(b"broken JPG")
        self.assertEqual(error.exception.status_code, 400)
        buffer = BytesIO()
        image.save(buffer, "JPEG")
        self.assertEqual(main.decode_image(buffer.getvalue()).size, image.size)

    def test_integrity_schema_ttl_and_db_guard(self):
        fake_time = [5]
        pending = PendingResults(capacity=1, ttl=2, clock=lambda: fake_time[0])
        with patch.object(main, "pending_results", pending):
            result = {"total_detected_regions": 1, "detections": [{"prediction": "Mature"}]}
            server = main.describe_detection(result, "upload", None, "a.jpg")
            token = server["result_id"]
            server["detections"][0]["prediction"] = "Forged"
            self.assertEqual(pending.get(token)[0]["detections"][0]["prediction"], "Mature")
            with self.assertRaises(ValidationError):
                SaveRequest(result_id=token, save_eligible=True)
            for db, status in (("unavailable", 503), ("ready", 409)):
                with patch.dict(main.database_status, status=db), self.assertRaises(HTTPException) as error:
                    main.save_detection_result(SaveRequest(result_id=token))
                self.assertEqual(error.exception.status_code, status)
            fake_time[0] = 7
            with self.assertRaises(HTTPException) as error:
                main.save_detection_result(SaveRequest(result_id=token))
            self.assertEqual(error.exception.status_code, 404)

    @unittest.skipUnless(PHOTO.exists(), "Genuine Kaora-App fixture unavailable")
    def test_actual_models_probabilities_and_handler(self):
        image = main.decode_image(PHOTO.read_bytes())
        image.thumbnail((500, 500), Image.Resampling.LANCZOS)
        crop = image.crop((60, 60, 340, 340))
        roi = main.run_calibrated_roi_inference(crop, 0, 0, 1, 1)
        self.assertAlmostEqual(sum(roi["ensemble"]["probabilities"].values()), 1, places=5)
        self.assertFalse(roi["save_eligible"])
        payload = BytesIO()
        image.save(payload, "PNG")

        class InMemoryUpload(UploadFile):
            async def read(self, size=-1):
                return self.file.read(size)

        async def inline(function, *args, **kwargs):
            return function(*args, **kwargs)

        payload.seek(0)
        with patch.object(main, "run_in_threadpool", inline):
            response = finish(main.detect_frame(
                InMemoryUpload(payload, filename="sample.png"), None, False, None, None,
                None, None, None, None, None, False, 0.1, 0.1, 0.38, 0.38,
            ))
        self.assertEqual(response["total_detected_regions"], sum(response["counts"].values()))
        self.assertEqual(response["analysis_mode"], "sliding_window")
        for detected in response["detections"]:
            box = detected["box"]
            self.assertLessEqual(box["x"] + box["width"], image.width)
            self.assertAlmostEqual(sum(detected["probabilities"].values()), 100, places=1)
        self.assertEqual(response["save_eligible"], bool(response["detections"]))
        snapshot_photo = BytesIO()
        image.crop((244, 0, 500, 256)).save(snapshot_photo, "PNG")
        snapshot_photo.seek(0)
        with patch.object(main, "run_in_threadpool", inline):
            snapshot = finish(main.save_snapshot(
                InMemoryUpload(snapshot_photo, filename="snapshot.png"), "camera-test", 256,
            ))
        self.assertEqual(snapshot["status"], "snapshot_analyzed")
        self.assertEqual(snapshot["analysis"]["counts"]["Immature"], 1)
        self.assertTrue(snapshot["analysis"]["save_eligible"])
        _, _, _, _, counts, details = validate_detection(snapshot["analysis"], "snapshot", "camera-test")
        self.assertEqual(counts["Immature"], 1)
        self.assertEqual(len(details), 1)
        self.assertFalse(snapshot["analysis"]["persistence_available"])
        self.assertIsNone(snapshot["session_id"])


if __name__ == "__main__":
    unittest.main()
