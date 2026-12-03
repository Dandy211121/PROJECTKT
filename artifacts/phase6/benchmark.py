"""Compare project snapshots using the same genuine weights and image corpus."""
import argparse
import ast
import hashlib
import json
import os
from pathlib import Path
import platform
import statistics
import sys
import time

import torch
from PIL import Image, ImageOps
from torchvision import transforms

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))
torch.set_num_threads(2)

from backend import main


def source_engine(name, resolution):
    snapshot = HERE / f"{name}.py.snapshot"
    tree = ast.parse(snapshot.read_text(encoding="utf-8-sig"))
    names = {"run_sliding_window_detection", "apply_nms", "compute_iou", "is_not_just_background"}
    tree.body = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in names]
    scope = vars(main).copy()
    scope["transform"] = transforms.Compose([
        transforms.Resize((resolution, resolution)), transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    exec(compile(tree, str(snapshot), "exec"), scope)
    return scope["run_sliding_window_detection"]


def corpus():
    reference = ROOT.parent / "Kaora-App/backend/storage/uploads"
    unique = set()
    for path in sorted(reference.rglob("*.jpg")):
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        if digest in unique:
            continue
        unique.add(digest)
        with Image.open(path) as photo:
            image = ImageOps.exif_transpose(photo).convert("RGB")
            size = image.size
            image.thumbnail((500, 500), Image.Resampling.LANCZOS)
        yield path.name, digest, size, image
        if len(unique) == 4:
            break
    yield "kontrol-polos", None, (480, 320), Image.new("RGB", (480, 320), (110, 80, 60))


def measure(engine, image, options, repeats):
    started = time.perf_counter()
    engine(image, **options)
    warmup_ms = (time.perf_counter() - started) * 1000
    times = []
    result = None
    for _ in range(repeats):
        started = time.perf_counter()
        result = engine(image, **options)
        times.append((time.perf_counter() - started) * 1000)
    return {"warmup_ms": warmup_ms, "ms": times, "mean_ms": statistics.mean(times),
            "median_ms": statistics.median(times), "result": result}


def run(stage):
    baseline = source_engine("baseline", 505)
    original = source_engine("original", 224)
    config = {"crop_size": 190, "stride": 130}
    captured = {"platform": platform.platform(), "cpu": os.getenv("PROCESSOR_IDENTIFIER"),
                "device": str(main.device), "torch": torch.__version__, "threads": torch.get_num_threads(),
                "checkpoint_hashes": {key: main.ensemble_status[key]["sha256"] for key in ("resnet18", "efficientnet_b0")},
                "samples": []}
    for name, digest, dimensions, image in corpus():
        row = {"name": name, "sha256": digest, "original_dimensions": dimensions, "dimensions": image.size}
        print("sample", name, image.size, flush=True)
        if stage == "before":
            row["archive"] = measure(original, image, config, 2)
            row["phase5"] = measure(baseline, image, {**config, "include_diagnostics": True}, 3)
            # Diagnostic only. Keep logit and cosine thresholds off this experiment.
            row["phase5_ablation"] = baseline(image, **config, min_logit=float("-inf"),
                                               min_similarity=-1, min_sim_eff=-1, include_diagnostics=True)
        else:
            row["phase5_equivalent"] = measure(baseline, image, {**config, "include_diagnostics": True}, 4)
            row["phase6_equivalent"] = measure(main.run_sliding_window_detection, image,
                                               {**config, "include_diagnostics": True}, 4)
            row["phase6_default"] = main.run_sliding_window_detection(image, include_diagnostics=True)
            row["phase6_sequential"] = main.run_sliding_window_detection(image, **config, batch_size=1,
                                                                         include_diagnostics=True)
        captured["samples"].append(row)
    (HERE / f"benchmark-{stage}.json").write_text(json.dumps(captured, indent=2), encoding="utf-8")


def run_probes():
    config = {"crop_size": 190, "stride": 130, "include_diagnostics": True}
    variant = source_engine("baseline", 224)
    original = source_engine("baseline", 505)
    results = {"resolution": []}
    samples = list(corpus())
    for name, _, _, image in samples[:-1]:
        results["resolution"].append({
            "name": name,
            "same_gates_224": variant(image, **config),
            "only_remove_logit_gate": original(image, **config, min_logit=float("-inf")),
            "only_remove_ood_gate": original(image, **config, min_similarity=-1, min_sim_eff=-1),
        })
    target = samples[1][-1]
    landscape = Image.new("RGB", (1140, 500), "black")
    landscape.paste(target, (0, 0))
    landscape.paste(target, (640, 0))
    started = time.perf_counter()
    results["composite_landscape"] = main.run_sliding_window_detection(landscape, **config)
    results["composite_ms"] = (time.perf_counter() - started) * 1000
    results["portrait_crop"] = main.run_sliding_window_detection(target.crop((0, 0, 350, 500)), **config)
    # Smaller fixed image for repeated batch-size comparisons without changing input tensors.
    benchmark_image = target.crop((150, 0, 500, 360))
    results["batch_profiles"] = {
        size: measure(main.run_sliding_window_detection, benchmark_image,
                      {**config, "batch_size": size}, 3)
        for size in (1, 4, 8, 16)
    }
    (HERE / "benchmark-probes.json").write_text(json.dumps(results, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("stage", choices=["before", "after", "probes"])
    stage = parser.parse_args().stage
    run_probes() if stage == "probes" else run(stage)
