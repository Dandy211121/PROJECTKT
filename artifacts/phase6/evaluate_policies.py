"""Offline diagnostic only. No routes, persistence, or production switches."""
import hashlib
import json
from itertools import islice

import numpy as np
import torch
from PIL import Image

from benchmark import HERE, corpus, main, measure, source_engine
from backend.sliding_window import window_geometry


def original_policy():
    return source_engine("original", 224)


def corrected_original(image):
    """Single scale, original probability policy, corrected preprocessing and geometry."""
    width, height = image.size
    side = min(280, width, height)
    windows = list(window_geometry(width, height, side, min(140, max(1, side // 2)), 1.0))
    gray = np.asarray(image.convert("L"))
    candidates = []
    batch_size = main.WINDOW_CONFIG["batch_size_" + main.device.type]
    valid = ((x, y, s) for x, y, s in windows if gray[y:y+s, x:x+s].std() >= 16)
    scored = 0
    batches = 0
    with torch.inference_mode():
        while batch := list(islice(valid, batch_size)):
            scored += len(batch)
            batches += 1
            inputs = torch.stack([main.transform(image.crop((x, y, x+s, y+s))) for x, y, s in batch]).to(main.device)
            a, b = main.model_resnet(inputs), main.model_effnet(inputs)
            probs = (a.softmax(1) + b.softmax(1)) / 2
            candidates.extend(
                detection((x, y, x+s, y+s), values, width, height)
                for (x, y, s), values in zip(batch, probs.tolist())
                if all(np.isfinite(values)) and max(values) >= .70
            )
    return output(candidates, .35, len(windows), scored, batches)


def detection(box, probabilities, width, height):
    x, y, right, bottom = box
    label = main.class_names[int(np.argmax(probabilities))]
    return {
        "box_xyxy": list(box), "box": dict(x=x, y=y, width=right-x, height=bottom-y),
        "prediction": label, "confidence": round(max(probabilities)*100, 2),
        "probabilities": dict(zip(main.class_names, [round(p*100, 2) for p in probabilities])),
        "box_normalized": dict(left=f"{x/width*100:.2f}%", top=f"{y/height*100:.2f}%",
                               width=f"{(right-x)/width*100:.2f}%", height=f"{(bottom-y)/height*100:.2f}%"),
    }


def output(candidates, iou, windows, scored, batches):
    selected = main.apply_nms(candidates, iou)
    counts = {label: sum(row["prediction"] == label for row in selected) for label in main.class_names}
    return dict(raw_candidate_boxes=len(candidates), total_detected_regions=len(selected),
                counts=counts, detections=selected, generated_windows=windows,
                windows_scored=scored, model_calls_per_model=batches)


def ablations(strict, size):
    config = strict["diagnostics"]["effective_config"]
    rows = strict["diagnostics"]["windows"]
    flags = {
        "strict_replay": None, "without_logit": "logit", "without_agreement": "agreement",
        "without_resnet_ood": "resnet_ood", "without_effnet_ood": "effnet_ood",
        "confidence_070": "confidence", "nms_035": "nms", "single_scale": "scale",
        "without_both_ood_interaction": "both_ood",
    }
    replay = {}
    for name, factor in flags.items():
        candidates, generated, scored = [], 0, 0
        for row in rows:
            if factor == "scale" and row["crop_size"] != min(config["crop_size"], *size):
                continue
            generated += 1
            if "ensemble_probabilities" not in row:
                continue
            scored += 1
            probs = row["ensemble_probabilities"]
            if not all(np.isfinite(probs + [row["max_logit_res"], row["max_logit_eff"],
                                            row["similarity_res"], row["similarity_eff"]])):
                continue
            if factor != "logit" and min(row["max_logit_res"], row["max_logit_eff"]) < config["min_logit"]:
                continue
            if factor != "agreement" and np.argmax(row["resnet18_probabilities"]) != np.argmax(row["efficientnet_b0_probabilities"]):
                continue
            if max(probs) < (.70 if factor == "confidence" else config["conf_threshold"]):
                continue
            if factor not in {"resnet_ood", "both_ood"} and row["similarity_res"] < config["min_similarity"]:
                continue
            if factor not in {"effnet_ood", "both_ood"} and row["similarity_eff"] < config["min_sim_eff"]:
                continue
            candidates.append(detection(row["coordinates"], probs, *size))
        replay[name] = output(candidates, .35 if factor == "nms" else config["iou_threshold"],
                              generated, scored, None)
    return replay


def geometry():
    results = []
    for frame, box in [
        ((300, 500), (98, 130, 160, 410)), ((500, 300), (168, 78, 438, 153)),
        ((500, 500), (203, 111, 383, 291)), ((500, 500), (151, 163, 211, 285)),
        ((500, 500), (86, 35, 446, 275)), ((260, 640), (76, 160, 141, 530)),
        ((1140, 500), (245, 30, 335, 255)), ((1140, 500), (880, 32, 970, 257)),
    ]:
        fw, fh = frame
        x, y, r, b = box
        normalized = (x/fw, y/fh, (r-x)/fw, (b-y)/fh)
        side = main.calibrated_crop_size(Image.new("RGB", frame), normalized)
        row = {"frame": frame, "box": box, "current_crop": side, "strategies": {}}
        for name, crop in (("geometric_mean", side), ("long_side", max(r-x, b-y))):
            windows = list(window_geometry(fw, fh, crop, max(25, round(.35*crop))))
            areas = [(max(0, min(r, a+s)-max(x, a))*max(0, min(b, c+s)-max(y, c)), s) for a, c, s in windows]
            intersection, winning_side = max(areas, key=lambda pair:(pair[0], -pair[1]))
            area = (r-x)*(b-y)
            row["strategies"][name] = dict(scales=sorted({s for _, _, s in windows}), windows=len(windows),
                best_box_coverage=intersection/area, coverage_without_alignment=min((r-x), max(s for _, _, s in windows)) *
                    min((b-y), max(s for _, _, s in windows))/area,
                box_fraction_of_winning_crop=area/(winning_side**2),
                full_box_windows=sum(value == area for value, _ in areas))
        results.append(row)
    return results


def policy_cases():
    inputs = list(corpus())
    photo = inputs[1][-1]
    landscape = Image.new("RGB", (1140, 500), (30, 30, 30))
    landscape.paste(photo, (0, 0))
    landscape.paste(photo, (640, 0))
    variants = [("komposit-lanskap", landscape), ("potongan-potret", photo.crop((80, 0, 380, 500)))]
    yy, xx = np.indices((360, 500))
    pattern = np.stack(((xx//17 % 2)*180, (yy//15 % 2)*160, (xx//13 % 2)*200), -1)
    variants.append(("kontrol-negatif-bertekstur-sintetis", Image.fromarray(pattern.astype(np.uint8))))
    return inputs + [(name, None, image.size, image) for name, image in variants]


def main_run():
    import argparse
    import os
    import platform
    parser = argparse.ArgumentParser()
    parser.add_argument("--repeats", type=int, default=3)
    args = parser.parse_args()
    archived = original_policy()
    report = {"runtime": {"platform": platform.platform(), "cpu": os.getenv("PROCESSOR_IDENTIFIER"),
                          "torch": torch.__version__, "device": str(main.device), "threads": torch.get_num_threads()},
              "checkpoint_hashes": {name: main.ensemble_status[name]["sha256"] for name in ("resnet18", "efficientnet_b0")},
              "repeats": args.repeats, "samples": [], "geometry": geometry()}
    dest = HERE / "closure-evaluation.json"
    for name, digest, source_size, image in policy_cases():
        print("evaluating", name, image.size, flush=True)
        width, height = image.size
        a = measure(archived, image, {}, args.repeats)
        side = min(width, height, 280)
        step = max(50, min(140, side//2))
        generated = ((width-side)//step+1)*((height-side)//step+1)
        scored = sum(main.is_not_just_background(image.crop((x,y,x+side,y+side)))
                     for y in range(0, height-side+1, step) for x in range(0, width-side+1, step))
        a["result"].update(generated_windows=generated, windows_scored=scored, model_calls_per_model=(scored+15)//16)
        b = measure(corrected_original, image, {}, args.repeats)
        c = measure(main.run_sliding_window_detection, image, {}, args.repeats)
        diagnostic = main.run_sliding_window_detection(image, include_diagnostics=True)
        d = ablations(diagnostic, image.size)
        def signature(rows):
            return [(row["box"], row["prediction"], row["confidence"]) for row in rows]
        assert signature(c["result"]["detections"]) == signature(d["strict_replay"]["detections"])
        c["result"]["diagnostics"] = diagnostic["diagnostics"]
        report["samples"].append({"name": name, "source_sha256": digest, "source_size": source_size,
            "pixel_sha256": hashlib.sha256(image.tobytes()).hexdigest(), "evaluation_size": image.size,
            "A": a, "B": b, "C": c, "D": d})
        dest.write_text(json.dumps(report, indent=2, allow_nan=False), encoding="utf-8")


if __name__ == "__main__":
    main_run()
