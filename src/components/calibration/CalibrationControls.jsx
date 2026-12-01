import React, { useState } from "react";
import {
  DEFAULT_MIN_LOGIT,
  DEFAULT_MIN_SIMILARITY,
  clamp,
} from "../../lib/calibration.js";

/**
 * Kontrol slider ukuran bingkai, info piksel kalibrasi, dan Pengaturan Lanjutan (accordion).
 */
export function CalibrationControls({
  guideBoxPx,
  minGuidePx,
  maxGuidePx,
  onSliderChange,
  calibratedCropSize,
  autoStride,
  iouThreshold,
  onIouChange,
  confThreshold,
  onConfChange,
  minLogit = DEFAULT_MIN_LOGIT,
  onMinLogitChange,
  minSimilarity = DEFAULT_MIN_SIMILARITY,
  onMinSimilarityChange,
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  return (
    <div className="cal-panel">
      <div className="cal-slider-row">
        <div className="cal-slider-head">
          <label htmlFor="cal-crop-slider">Ukuran Bingkai Panduan</label>
          <span className="cal-badge-chip">Auto-Overlap ~65%</span>
        </div>
        <input
          id="cal-crop-slider"
          type="range"
          className="cal-range"
          min={minGuidePx}
          max={maxGuidePx}
          value={clamp(Math.round(guideBoxPx), minGuidePx, maxGuidePx)}
          onChange={(e) => onSliderChange(Number(e.target.value))}
        />
        <div className="cal-info-line">
          Ukuran Kalibrasi: <b>{calibratedCropSize} px</b> (Auto-Stride:{" "}
          <b>{autoStride} px</b>)
        </div>
      </div>

      <div className="cal-accordion">
        <button
          type="button"
          className="cal-accordion-btn"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((prev) => !prev)}
        >
          <span>Pengaturan Lanjutan</span>
          <span className={`cal-chevron ${advancedOpen ? "open" : ""}`}>▾</span>
        </button>

        {advancedOpen && (
          <div className="cal-accordion-body">
            <div className="cal-adv-item">
              <div className="cal-slider-head">
                <label htmlFor="cal-iou-slider">
                  Toleransi Buah Berdempetan (<code>iou_threshold</code>)
                </label>
                <b>{iouThreshold.toFixed(2)}</b>
              </div>
              <input
                id="cal-iou-slider"
                type="range"
                className="cal-range"
                min={0.1}
                max={0.8}
                step={0.05}
                value={iouThreshold}
                onChange={(e) => onIouChange(Number(e.target.value))}
              />
              <small className="mut">
                Naikkan ke 0.40 jika banyak buah tumbuh menempel dalam satu tangkai.
              </small>
            </div>

            <div className="cal-adv-item">
              <div className="cal-slider-head">
                <label htmlFor="cal-conf-slider">
                  Ambang Keyakinan AI (<code>conf_threshold</code>)
                </label>
                <b>{confThreshold.toFixed(2)}</b>
              </div>
              <input
                id="cal-conf-slider"
                type="range"
                className="cal-range"
                min={0.4}
                max={0.99}
                step={0.01}
                value={confThreshold}
                onChange={(e) => onConfChange(Number(e.target.value))}
              />
            </div>

            <div className="cal-adv-item">
              <div className="cal-slider-head">
                <label htmlFor="cal-logit-slider">
                  Sensitivitas Filter Latar (<code>min_logit</code>)
                </label>
                <b>{minLogit.toFixed(1)}</b>
              </div>
              <input
                id="cal-logit-slider"
                type="range"
                className="cal-range"
                min={0.0}
                max={6.0}
                step={0.1}
                value={minLogit}
                onChange={(e) => onMinLogitChange?.(Number(e.target.value))}
              />
              <small className="mut">
                Naikkan jika daun/batang masih terdeteksi; turunkan jika pencahayaan kebun redup.
              </small>
            </div>

            <div className="cal-adv-item">
              <div className="cal-slider-head">
                <label htmlFor="cal-similarity-slider">
                  Filter Kemiripan Fitur Buah (<code>min_similarity</code>)
                </label>
                <b>{minSimilarity.toFixed(2)}</b>
              </div>
              <input
                id="cal-similarity-slider"
                type="range"
                className="cal-range"
                min={0.3}
                max={0.95}
                step={0.01}
                value={minSimilarity}
                onChange={(e) => onMinSimilarityChange?.(Number(e.target.value))}
              />
              <small className="mut">
                Semakin tinggi semakin ketat menolak objek di luar fitur buah kakao (daun/ranting).
              </small>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
