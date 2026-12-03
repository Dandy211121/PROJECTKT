"""Run ROI inference and the server save guard directly, without a network socket."""

import faulthandler
import os
from contextlib import closing
from pathlib import Path
import sys
from tempfile import SpooledTemporaryFile

import torch
from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
torch.set_num_threads(1)

from backend.main import detect_calibrated_roi, get_cocoa_verifier_status, save_verified_result


def run_without_socket(operation):
    # The upload stays in memory, so the endpoint can finish without an asyncio socketpair.
    with closing(operation):
        try:
            operation.send(None)
        except StopIteration as done:
            return done.value
        raise AssertionError("Endpoint unexpectedly waited for asynchronous I/O")


def main():
    assert get_cocoa_verifier_status()["status"] == "NOT_READY"
    print("PASS status verifier: NOT_READY")
    try:
        run_without_socket(save_verified_result({"save_eligible": False}))
    except HTTPException as error:
        assert error.status_code == 503 and error.detail["code"] == "VERIFIED_SAVE_UNAVAILABLE"
        print("PASS proteksi simpan server: HTTP 503 VERIFIED_SAVE_UNAVAILABLE")
    else:
        raise AssertionError("Hasil kondisional tidak boleh disimpan")

    reference = Path(os.environ.get("KAORA_REFERENCE", ROOT.parent / "Kaora-App"))
    photo = reference / "backend/storage/uploads/2026/11/27/bd4b5fc9-33a7-4017-b2c9-e00f05b616a4.jpg"
    data = photo.read_bytes()
    with SpooledTemporaryFile(max_size=len(data) + 1) as stream:
        stream.write(data)
        stream.seek(0)
        image = UploadFile(stream, filename=photo.name, headers=Headers({"content-type": "image/jpeg"}))
        result = run_without_socket(detect_calibrated_roi(image, 0.2, 0.2, 0.6, 0.6))
    assert result["analysis_mode"] == "calibrated_roi"
    assert result["save_eligible"] is False
    print("PASS inference ROI aktual:", result["ensemble"])


if __name__ == "__main__":
    faulthandler.dump_traceback_later(30, exit=True)
    try:
        main()
    finally:
        faulthandler.cancel_dump_traceback_later()
