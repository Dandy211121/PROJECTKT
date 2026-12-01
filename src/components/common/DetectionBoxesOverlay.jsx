import React from "react";
import { formatPredictionLabel } from "../../lib/format.js";

export function DetectionBoxesOverlay({ detections = [], wrapped = false }) {
  const boxes = detections.map((det) => (
    <div
      key={det.id}
      className={`ai-box ${det.type || "ripe"}`}
      style={{
        left: det.box_normalized.left,
        top: det.box_normalized.top,
        width: det.box_normalized.width,
        height: det.box_normalized.height,
      }}
    >
      <span className="ai-box-lbl">
        {formatPredictionLabel(det.prediction)} {Math.round(det.confidence)}%
      </span>
    </div>
  ));

  if (!wrapped) {
    return boxes;
  }

  return <div className="ai-boxes-layer">{boxes}</div>;
}
