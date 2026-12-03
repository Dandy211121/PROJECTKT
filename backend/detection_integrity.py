"""Server-owned, short-lived records for accepted inference results."""
from collections import OrderedDict
from copy import deepcopy
import math
from pathlib import PureWindowsPath
import secrets
from threading import Lock
from time import monotonic

from pydantic import BaseModel, ConfigDict, Field


class SaveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    result_id: str = Field(pattern=r"^[A-Za-z0-9_-]{32}$")


MATURITY_TYPES = {"Immature": "unripe", "Mature": "ripe", "Overmature": "overripe"}


class InvalidDetection(ValueError):
    pass


def validate_detection(result, source_type, camera_id):
    def integer(value, minimum, maximum):
        if type(value) is not int or not minimum <= value <= maximum:
            raise InvalidDetection("Dimensi, kotak, atau jumlah kandidat tidak valid.")
        return value

    def percentage(value):
        if type(value) not in (float, int) or not math.isfinite(value) or not 0 <= value <= 100:
            raise InvalidDetection("Nilai keyakinan atau probabilitas tidak valid.")
        return value

    if (source_type not in {"upload", "snapshot"} or result.get("analysis_mode") != "sliding_window"
            or result.get("result_validity") != "ACCEPTED_DETECTIONS" or result.get("save_eligible") is not True):
        raise InvalidDetection("Hasil tidak memenuhi syarat penyimpanan.")
    if camera_id is not None and (not isinstance(camera_id, str) or not 0 < len(camera_id) <= 64):
        raise InvalidDetection("Identitas kamera tidak valid.")
    size = result.get("image_size")
    if not isinstance(size, dict):
        raise InvalidDetection("Metadata gambar tidak valid.")
    w, h = (integer(size.get(axis), 1, 16_000_000) for axis in ("width", "height"))
    if w * h > 16_000_000:
        raise InvalidDetection("Ukuran gambar tidak valid.")
    detections = result.get("detections")
    if not isinstance(detections, list) or not 0 < len(detections) <= 2048:
        raise InvalidDetection("Tidak ada kandidat yang dapat disimpan atau jumlahnya melebihi batas.")
    raw = integer(result.get("raw_candidate_boxes"), len(detections), 2048)
    counts = dict.fromkeys(MATURITY_TYPES, 0)
    details = []
    for detection in detections:
        if not isinstance(detection, dict) or not isinstance(detection.get("box"), dict):
            raise InvalidDetection("Kotak kandidat tidak valid.")
        box = detection["box"]
        x = integer(box.get("x"), 0, w - 1)
        y = integer(box.get("y"), 0, h - 1)
        bw = integer(box.get("width"), 1, w - x)
        bh = integer(box.get("height"), 1, h - y)
        label = detection.get("prediction")
        if not isinstance(label, str) or label not in MATURITY_TYPES:
            raise InvalidDetection("Kelas kematangan tidak valid.")
        confidence = percentage(detection.get("confidence"))
        probabilities = detection.get("probabilities")
        if not isinstance(probabilities, dict):
            raise InvalidDetection("Probabilitas kandidat tidak valid.")
        values = [percentage(probabilities.get(key)) for key in MATURITY_TYPES]
        counts[label] += 1
        details.append((x, y, bw, bh, f"{100*x/w:.2f}%", f"{100*y/h:.2f}%",
                        f"{100*bw/w:.2f}%", f"{100*bh/h:.2f}%", label,
                        MATURITY_TYPES[label], confidence, *values))
    filename = result.get("filename")
    filename = PureWindowsPath(filename).name[:255] if isinstance(filename, str) else None
    return filename, w, h, raw, counts, details


class PendingResults:
    def __init__(self, capacity=128, ttl=900, clock=monotonic):
        self.capacity = capacity
        self.ttl = ttl
        self.clock = clock
        self.records = OrderedDict()
        self.lock = Lock()

    def issue(self, result, source_type, camera_id):
        token = secrets.token_urlsafe(24)
        record = deepcopy({key: value for key, value in result.items() if key != "diagnostics"})
        with self.lock:
            self.records[token] = (self.clock() + self.ttl, record, source_type, camera_id)
            if len(self.records) > self.capacity:
                self.records.popitem(last=False)
        return token

    def get(self, token):
        with self.lock:
            entry = self.records.get(token)
            if entry is None:
                return None
            if self.clock() >= entry[0]:
                del self.records[token]
                return None
            return deepcopy(entry[1:])
