import React from "react";
import { Icon, Badge, Card } from "../../components/ui/index.js";
import {
  CropCalibrationOverlay,
  CalibrationControls,
} from "../../components/calibration/index.js";

export function CalibrationStage({
  img,
  previewImgRef,
  calibration,
  iouThreshold,
  onIouChange,
  confThreshold,
  onConfChange,
  minLogit,
  onMinLogitChange,
  minSimilarity,
  onMinSimilarityChange,
  backendOnline,
  onRunDetection,
  onOpenFilePicker,
  onReset,
}) {
  return (
    <Card className="work">
      <div className="hd" style={{ marginBottom: "12px" }}>
        <div>
          <h3>Kalibrasi Ukuran Buah Kakao</h3>
          <p className="sub" style={{ margin: "2px 0 0" }}>
            Paskan kotak kuning pada 1 buah kakao utuh agar pemindaian multi-skala akurat.
          </p>
        </div>
        <Badge c={backendOnline ? "ok" : "off"}>
          {backendOnline ? "AI Backend Online" : "Mode Offline"}
        </Badge>
      </div>

      <div className="cam big ai-preview-container">
        <div className="ai-img-stage">
          <img
            ref={previewImgRef}
            src={img}
            alt="Pratinjau kalibrasi buah kakao"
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
        iouThreshold={iouThreshold}
        onIouChange={onIouChange}
        confThreshold={confThreshold}
        onConfChange={onConfChange}
        minLogit={minLogit}
        onMinLogitChange={onMinLogitChange}
        minSimilarity={minSimilarity}
        onMinSimilarityChange={onMinSimilarityChange}
      />

      <div className="acts c">
        <button className="btn" onClick={onRunDetection}>
          <Icon n="scan" />
          Deteksi Sekarang
        </button>
        <button className="btn ghost" onClick={onOpenFilePicker}>
          Ganti Foto
        </button>
        <button className="btn ghost" onClick={onReset}>
          Batal
        </button>
      </div>
    </Card>
  );
}
