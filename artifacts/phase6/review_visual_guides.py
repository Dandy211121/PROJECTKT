"""Exploratory human-marked rectangles, not maturity labels or a held-out test."""
import json

from PIL import Image, ImageDraw

from benchmark import HERE, corpus, main
from backend.sliding_window import window_geometry

# Approximate rectangles marked on the 505×505 source photos by visual review.
MARKS = {
    "12a6cb0c": [(191, 200, 290, 340)],
    "551c8f7f": [(47, 184, 94, 247), (200, 226, 240, 273), (233, 210, 262, 274), (303, 258, 331, 312)],
    "b1c23b44": [(173, 153, 315, 317)],
}


def overlap(a, b):
    return max(0, min(a[2], b[2])-max(a[0], b[0])) * max(0, min(a[3], b[3])-max(a[1], b[1]))


def inspect_guide(image, box):
    w, h = image.size
    x, y, r, b = box
    side = main.calibrated_crop_size(image, (x/w, y/h, (r-x)/w, (b-y)/h))
    area = (r-x)*(b-y)
    variants = {}
    long_side = max(80, min(1600, max(r-x, b-y)))
    for name, crop in (("current", side), ("long_side_geometry_only", long_side)):
        windows = list(window_geometry(w, h, crop, max(25, round(.35*crop))))
        overlaps = [overlap(box, (a, c, a+s, c+s))/area for a, c, s in windows]
        variants[name] = {"crop_size": crop, "scales": sorted({size for _, _, size in windows}),
                          "windows": len(windows), "best_coverage": max(overlaps),
                          "full_box_windows": overlaps.count(1)}
    return variants


def main_review():
    metrics = json.loads((HERE / "closure-evaluation.json").read_text(encoding="utf-8"))
    inputs = {name[:8]: (source_size, image) for name, _, source_size, image in corpus() if name[:8] in MARKS}
    tile = 330
    canvas = Image.new("RGB", (tile*4, (tile+24)*len(inputs)), "#151815")
    entries = []
    for i, sample in enumerate(s for s in metrics["samples"] if s["name"][:8] in inputs):
        key = sample["name"][:8]
        (sw, sh), image = inputs[key]
        marks = [tuple(round(value*(image.width/sw if index%2 == 0 else image.height/sh))
                       for index, value in enumerate(mark)) for mark in MARKS[key]]
        visual = {"sample": key, "approximate_boxes": marks,
                  "calibration": [inspect_guide(image, box) for box in marks], "policies": {}}
        for j, policy in enumerate(("PANDUAN VISUAL", "A", "B", "C")):
            boxes = []
            if j:
                predictions = sample[policy]["result"]["detections"]
                boxes = [(v["box"]["x"], v["box"]["y"], v["box"]["x"]+v["box"]["width"],
                          v["box"]["y"]+v["box"]["height"]) for v in predictions]
                visual["policies"][policy] = {
                    "predicted_boxes": len(boxes),
                    "max_target_coverage": [max((overlap(mark, box) / ((mark[2]-mark[0])*(mark[3]-mark[1]))
                                                 for box in boxes), default=0) for mark in marks],
                    "predictions_overlapping_no_mark": sum(not any(overlap(mark, box) for mark in marks) for box in boxes),
                }
            panel = image.resize((tile, tile), Image.Resampling.LANCZOS)
            draw = ImageDraw.Draw(panel)
            scale = tile / image.width
            for rectangles, color in ((marks, "#47f0a8"), (boxes, "#ffb745")):
                for rect in rectangles:
                    draw.rectangle(tuple(round(v*scale) for v in rect), outline=color, width=2)
            start = (j*tile, i*(tile+24))
            canvas.paste(panel, (start[0], start[1]+24))
            label = f"{key}  {policy}" + (f"  {len(boxes)} kandidat" if j else "")
            ImageDraw.Draw(canvas).text((start[0]+6, start[1]+6), label, fill="white")
        entries.append(visual)
    canvas.save(HERE / "closure-visual-guides.jpg", quality=87)
    (HERE / "closure-visual-guides.json").write_text(json.dumps(entries, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main_review()
