"""Compare exact supplied copies with active weights without installing them."""
import argparse
import hashlib
import json
from pathlib import Path

import torch
from torch import nn
from torchvision import models

ROOT = Path(__file__).resolve().parents[2]


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024*1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def inspect(path):
    checkpoint = torch.load(path, map_location="cpu", weights_only=True)
    if not isinstance(checkpoint, dict):
        raise ValueError("Unsupported checkpoint container")
    key = next((key for key in ("state_dict", "model_state_dict") if key in checkpoint), None)
    state = checkpoint[key] if key else checkpoint
    if not isinstance(state, dict) or not all(isinstance(tensor, torch.Tensor) for tensor in state.values()):
        raise ValueError("Expected a tensor state dictionary")
    metadata = {key: checkpoint[key] for key in ("epoch", "class_names", "class_to_idx", "architecture")
                if key in checkpoint and isinstance(checkpoint[key], (str, int, list, tuple, dict))}
    return state, {"filename": path.name, "size": path.stat().st_size, "sha256": sha256(path),
                   "state_key": key, "key_count": len(state), "training_metadata": metadata}


def compare(architecture, active, supplied):
    reference, result = inspect(active)
    result = {"architecture": architecture, "active": result,
              "supplied": {"filename": supplied.name, "status": "UNAVAILABLE"}}
    if not supplied.is_file():
        return result
    candidate, result["supplied"] = inspect(supplied)
    result["only_active_keys"] = sorted(reference.keys() - candidate.keys())
    result["only_supplied_keys"] = sorted(candidate.keys() - reference.keys())
    difference = {}
    for key in sorted(reference.keys() & candidate.keys()):
        a, b = reference[key], candidate[key]
        if a.shape != b.shape:
            difference[key] = {"shape": [list(a.shape), list(b.shape)]}
        elif a.dtype != b.dtype:
            difference[key] = {"dtype": [str(a.dtype), str(b.dtype)]}
        elif not torch.equal(a.contiguous().reshape(-1).view(torch.uint8), b.contiguous().reshape(-1).view(torch.uint8)):
            difference[key] = {"tensor_bytes_equal": False}
    result["tensor_differences"] = difference
    result["same_weight_tensors"] = not (difference or result["only_active_keys"] or result["only_supplied_keys"])
    if architecture == "resnet18":
        model = models.resnet18(weights=None)
        model.fc = nn.Linear(model.fc.in_features, 3)
    else:
        model = models.efficientnet_b0(weights=None)
        model.classifier[1] = nn.Linear(model.classifier[1].in_features, 3)
    try:
        model.load_state_dict(candidate, strict=True)
        result["supplied"]["architecture_compatible"] = True
    except RuntimeError:
        result["supplied"]["architecture_compatible"] = False
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("copies", type=Path, help="Directory containing the unmodified _augmented.pth files")
    args = parser.parse_args()
    torch.set_num_threads(2)
    print(json.dumps([
        compare(model, ROOT / "backend" / "models" / f"best_{model}_cocoa.pth",
                args.copies / f"best_{model}_cocoa_augmented.pth")
        for model in ("resnet18", "efficientnet_b0")
    ], indent=2, default=str))
