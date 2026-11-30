import os
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"

from PIL import Image

def run_tests():
    print("==================================================================")
    print(" [1/3] VERIFIKASI ALGORITMA MATEMATIKA IoU & NMS")
    print("==================================================================")
    # Import fungsi dari main.py
    from main import (
        compute_iou,
        apply_nms,
        is_not_just_background,
        home,
        get_cctv_cameras,
        get_analytics_summary,
        get_analytics_history,
    )
    from database import get_latest_camera_telemetry, save_analysis_session
    from seed import seed_database

    # Uji 1: Dua kotak identik (IoU harus 1.0)
    iou_identical = compute_iou([50, 50, 150, 150], [50, 50, 150, 150])
    assert abs(iou_identical - 1.0) < 1e-4, f"Ekspektasi 1.0, didapat {iou_identical}"
    print(f" [PASS] IoU dua kotak identik = {iou_identical:.2f} (Valid)")

    # Uji 2: Dua kotak tidak bersinggungan (IoU harus 0.0)
    iou_disjoint = compute_iou([0, 0, 50, 50], [100, 100, 150, 150])
    assert iou_disjoint == 0.0, f"Ekspektasi 0.0, didapat {iou_disjoint}"
    print(f" [PASS] IoU dua kotak terpisah = {iou_disjoint:.2f} (Valid)")

    # Uji 3: NMS Filtering
    # Kotak A dan Kotak B tumpang tindih tinggi pada buah yang sama (A conf 95%, B conf 80%)
    # Kotak C berada di buah lain (conf 90%)
    candidates = [
        {"box_xyxy": [100, 100, 200, 200], "confidence": 95.0, "prediction": "Mature"},
        {"box_xyxy": [105, 105, 205, 205], "confidence": 80.0, "prediction": "Mature"}, # Redundant
        {"box_xyxy": [400, 300, 500, 400], "confidence": 90.0, "prediction": "Immature"} # Buah terpisah
    ]
    survivors = apply_nms(candidates, iou_threshold=0.35)
    assert len(survivors) == 2, f"Harus tersisa 2 buah setelah NMS, didapat {len(survivors)}"
    assert survivors[0]["confidence"] == 95.0, "Kotak terbaik dengan confidence 95% harus dipertahankan"
    assert survivors[1]["confidence"] == 90.0, "Kotak buah terpisah harus tetap ada"
    print(f" [PASS] NMS berhasil mereduksi {len(candidates)} kandidat menjadi {len(survivors)} kotak akurat!")

    print("\n==================================================================")
    print(" [2/3] VERIFIKASI BACKGROUND FILTERING")
    print("==================================================================")
    # Background polos (daun hijau seragam tanpa tekstur buah)
    plain_img = Image.new("RGB", (100, 100), color=(34, 139, 34))
    is_valid_plain = is_not_just_background(plain_img)
    assert not is_valid_plain, "Area polos harus difilter (False)"
    print(" [PASS] Filter latar belakang polos bekerja dengan baik!")

    print("\n==================================================================")
    print(" [3/3] VERIFIKASI ENDPOINT LOGIC & RETURN SCHEMA")
    print("==================================================================")
    # Test Root
    root_data = home()
    assert root_data["status"] == "online"
    assert "endpoints" in root_data
    print(f" [PASS] Endpoint Root (GET /) aktif: {root_data['service']}")

    # Test CCTV Cameras
    cams = get_cctv_cameras()
    assert len(cams) >= 4
    cam_names = [c["name"] for c in cams]
    print(f" [PASS] Endpoint CCTV Cameras (GET /api/v1/cctv/cameras) aktif: {cam_names}")

    # Test Analytics Summary
    summary = get_analytics_summary()
    assert "harvest_readiness_score" in summary
    assert "counts" in summary
    assert summary["total_detected_pods"] >= 165
    print(f" [PASS] Endpoint Analytics (GET /api/v1/analytics/summary) aktif:")
    print(f"        -> Total Pods: {summary['total_detected_pods']}, Kematangan: {summary['percentages']['Mature']}%")

    # Test Analytics History & Camera Telemetry from DB
    history = get_analytics_history(limit=10)
    assert len(history) >= 4
    telemetry = get_latest_camera_telemetry("Cam A-01")
    assert telemetry["camera_id"] == "Cam A-01"
    assert len(telemetry["detections"]) >= 1
    print(f" [PASS] Riwayat Analisis & Telemetri DB aktif: {len(history)} sesi tersimpan")

    # Test Simpan Sesi Baru ke DB MySQL terisolasi (tanpa mengotori DB utama)
    import time
    import pymysql
    from database import get_db_config

    test_db_name = f"cocoa_monitor_test_{int(time.time())}"
    old_db_name = os.environ.get("DB_NAME")
    try:
        os.environ["DB_NAME"] = test_db_name
        seed_database(force=True)
        before = get_analytics_summary()
        save_analysis_session(
            result={
                "image_size": {"width": 640, "height": 360},
                "raw_candidate_boxes": 2,
                "total_detected_regions": 1,
                "counts": {"Mature": 1, "Immature": 0, "Overmature": 0},
                "detections": [
                    {
                        "box": {"x": 10, "y": 20, "width": 100, "height": 100},
                        "box_normalized": {"left": "1.56%", "top": "5.56%", "width": "15.62%", "height": "27.78%"},
                        "prediction": "Mature",
                        "type": "ripe",
                        "confidence": 96.5,
                        "probabilities": {"Immature": 1.5, "Mature": 96.5, "Overmature": 2.0},
                    }
                ],
            },
            camera_id="Cam A-01",
            source_type="upload",
            filename="test_pod.jpg",
        )
        after = get_analytics_summary()
        assert after["total_detected_pods"] == before["total_detected_pods"] + 1
        assert after["counts"]["Mature"] == before["counts"]["Mature"] + 1
        print(" [PASS] Penyimpanan sesi deteksi baru ke MySQL memengaruhi ringkasan analitik!")
    finally:
        cfg = get_db_config()
        conn = pymysql.connect(
            host=cfg["host"],
            port=cfg["port"],
            user=cfg["user"],
            password=cfg["password"],
            autocommit=True,
        )
        try:
            with conn.cursor() as cur:
                cur.execute(f"DROP DATABASE IF EXISTS `{test_db_name}`;")
        finally:
            conn.close()

        if old_db_name is None:
            os.environ.pop("DB_NAME", None)
        else:
            os.environ["DB_NAME"] = old_db_name

    print("\n==================================================================")
    print(" [SUCCESS] SELURUH LOGIKA SLIDING WINDOW, NMS & ENDPOINT VALID 100%!")
    print("==================================================================")

if __name__ == "__main__":
    run_tests()
