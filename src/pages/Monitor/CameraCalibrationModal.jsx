import React from "react";
import { Icon } from "../../components/ui/index.js";
import {
  CropCalibrationOverlay,
  CalibrationControls,
} from "../../components/calibration/index.js";

export function CameraCalibrationModal({
  snapshotUrl,
  selectedCameraId,
  snapshotImgRef,
  calibration,
  camIou,
  onIouChange,
  camConf,
  onConfChange,
  camMinLogit,
  onMinLogitChange,
  camMinSimilarity,
  onMinSimilarityChange,
  onApply,
  onClose,
}) {
  if (!snapshotUrl) return null;

  return (
    <div
      className="cal-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Kalibrasi Kamera CCTV"
    >
      <div className="cal-modal-card">
        <div className="hd" style={{ marginBottom: "12px" }}>
          <div>
            <h3>Kalibrasi Kamera · {selectedCameraId}</h3>
            <p className="sub" style={{ margin: "2px 0 0" }}>
              Sesuaikan kotak kuning dengan ukuran 1 buah kakao pada frame kamera ini.
            </p>
          </div>
          <button type="button" className="btn ghost" onClick={onClose}>
            Tutup
          </button>
        </div>

        <div className="cam big ai-preview-container">
          <div className="ai-img-stage">
            <img
              ref={snapshotImgRef}
              src={snapshotUrl}
              alt="Snapshot kalibrasi kamera"
              className="ai-frame-img"
            />
            <CropCalibrationOverlay
              rect={calibration.rect}
              box={calibration.box}
              minGuidePx={calibration.minGuidePx}
              maxGuidePx={calibration.maxGuidePx}
              onBoxChange={calibration.setBox}
            />
          </div>
        </div>

        <CalibrationControls
          guideBoxPx={calibration.box.size}
          minGuidePx={calibration.minGuidePx}
          maxGuidePx={calibration.maxGuidePx}
          onSliderChange={calibration.setGuideBoxSize}
          calibratedCropSize={calibration.calibratedCropSize}
          autoStride={calibration.autoStride}
          iouThreshold={camIou}
          onIouChange={onIouChange}
          confThreshold={camConf}
          onConfChange={onConfChange}
          minLogit={camMinLogit}
          onMinLogitChange={onMinLogitChange}
          minSimilarity={camMinSimilarity}
          onMinSimilarityChange={onMinSimilarityChange}
        />

        <div className="acts c">
          <button className="btn" onClick={onApply}>
            <Icon n="check" />
            Simpan Kalibrasi Kamera
          </button>
          <button className="btn ghost" onClick={onClose}>
            Batal
          </button>
        </div>
      </div>
    </div>
  );
}
