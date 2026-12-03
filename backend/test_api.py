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
        get_model_status,
        validate_and_extract_roi,
        pipeline_ready,
    )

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

    print("\n[PASS] Verifikasi Kontrak ROI")
    roi_image = Image.new("RGB", (505, 505), color=(120, 80, 40))
    roi_result = validate_and_extract_roi(
        roi_image,
        roi_x=0.198,
        roi_y=0.178,
        roi_width=0.604,
        roi_height=0.614,
    )
    assert roi_result["pixel"] == {"left": 100, "top": 90, "right": 405, "bottom": 400}
    assert roi_result["effective_crop_size"] == [305, 310]
    print(" [PASS] Konversi normalized ROI -> pixel crop = [100, 90, 405, 400]")

    try:
        validate_and_extract_roi(
            roi_image,
            roi_x=1.2,
            roi_y=0.1,
            roi_width=0.2,
            roi_height=0.2,
        )
        raise AssertionError("ROI di luar bounds harus ditolak")
    except ValueError:
        print(" [PASS] ROI di luar bounds ditolak dengan ValueError")

    assert pipeline_ready(), "Checkpoint dan centroid asli harus siap"
    print(" [PASS] Pipeline deteksi siap dengan dua checkpoint dan centroid.")

    print("\n==================================================================")
    print(" [3/3] VERIFIKASI ENDPOINT LOGIC & RETURN SCHEMA")
    print("==================================================================")
    # Test Root
    root_data = home()
    assert root_data["status"] == "online"
    assert "endpoints" in root_data
    print(f" [PASS] Endpoint Root (GET /) aktif: {root_data['service']}")

    model_status = get_model_status()
    assert model_status["ready_for_inference"] is True
    assert model_status["ensemble"]["resnet18"]["loaded"] is True
    assert model_status["ensemble"]["efficientnet_b0"]["loaded"] is True
    print(" [PASS] Status readiness model memisahkan API, ensemble, dan database.")

    print("Uji tulis MySQL terisolasi: artifacts/phase6/test_mysql_phase6c.py --isolated")

if __name__ == "__main__":
    run_tests()
