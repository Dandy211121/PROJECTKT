import React from "react";
import { Icon, Badge, Card } from "../../components/ui/index.js";
import { CropCalibrationOverlay } from "../../components/calibration/index.js";

export function CalibrationStage({
  img,
  previewImgRef,
  calibration,
  backendOnline,
  onRunDetection,
  onOpenFilePicker,
  onReset,
  onRunWithoutCalibration,
}) {
  return (
    <div className="deteksi-layout">
      <Card className="deteksi-panel calib-camera-card">
        <div className="deteksi-panel-header">
          <div className="deteksi-panel-title-wrap">
            <span className="deteksi-mini-icon"><Icon n="scan" s={18} /></span>
            <div>
              <h2>Kalibrasi Area Buah Kakao</h2>
              <p>Sesuaikan kotak dengan ukuran satu buah. Sistem memakai ukurannya untuk memindai seluruh foto.</p>
            </div>
          </div>
          <span className="deteksi-status" data-ready={backendOnline}>
            {backendOnline ? "Backend terhubung" : "Backend offline"}
          </span>
        </div>

      <div className="cam big ai-preview-container calib-camera-stage">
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

      <div className="deteksi-actions">
        <button className="btn" onClick={onRunDetection}>
          <Icon n="scan" />
          Konfirmasi &amp; Analisis
        </button>
        <button className="btn ghost" onClick={onOpenFilePicker}>
          Ganti Foto
        </button>
        <button className="btn ghost" onClick={() => calibration.syncRect(true)}>
          Reset Bingkai
        </button>
        <button className="btn ghost" onClick={onReset}>
          Batal
        </button>
      </div>
      </Card>

      <aside className="deteksi-guide calib-guide-card">
        <div className="deteksi-guide-header">
          <span className="deteksi-mini-icon guide-icon"><Icon n="scan" s={18} /></span>
          <div><h2>Panduan Kalibrasi</h2><p>Atur area analisis sebelum inference.</p></div>
        </div>
        <div className="deteksi-steps">
          {[
            ["1", "Geser Kotak", "Pindahkan bingkai ke posisi buah kakao."],
            ["2", "Sesuaikan Lebar", "Gunakan handle samping untuk mengubah lebar."],
            ["3", "Sesuaikan Tinggi", "Gunakan handle bawah untuk mengubah tinggi."],
          ].map(([number, title, text]) => (
            <div className="deteksi-step" key={number}>
              <span className="step-number">{number}</span>
              <div><h3>{title}</h3><p>{text}</p></div>
            </div>
          ))}
        </div>
        <div className="calibration-experimental">
          <button type="button" className="btn ghost" onClick={onRunWithoutCalibration}>Pindai dengan Ukuran Bawaan</button>
        </div>
      </aside>
    </div>
  );
}
