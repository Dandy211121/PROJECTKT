import React, { useEffect } from "react";
import { Icon, Badge, Card, Tabs } from "../../components/ui/index.js";

export function CaptureStage({
  mode,
  onModeChange,
  webcamActive,
  webcamStream,
  videoRef,
  cameraFacing,
  onToggleFacing,
  onCaptureAndDetect,
  onPickFile,
  onOpenFilePicker,
  backendOnline,
}) {
  useEffect(() => {
    if (webcamActive && videoRef.current && videoRef.current.srcObject !== webcamStream) {
      videoRef.current.srcObject = webcamStream;
    }
  }, [webcamActive, webcamStream, videoRef]);

  return (
    <div className="deteksi-layout">
      <Card className="deteksi-panel calib-camera-card">
        <div className="deteksi-panel-header">
          <div className="deteksi-panel-title-wrap">
            <span className="deteksi-mini-icon"><Icon n="cam" s={18} /></span>
            <div>
              <h2>Ambil atau Unggah Gambar</h2>
              <p>Siapkan satu sampel buah kakao untuk kalibrasi.</p>
            </div>
          </div>
          <span className="deteksi-status" data-ready={backendOnline}>
            API {backendOnline ? "terhubung" : "offline"}
          </span>
        </div>

        <div className="deteksi-mode-tabs" data-active={mode === "Kamera Langsung" ? "camera" : "upload"}>
          <Tabs v={mode} items={["Unggah Foto", "Kamera Langsung"]} on={onModeChange} />
        </div>

        {mode === "Kamera Langsung" ? (
          <>
          <div className="cam big deteksi-cam" style={{ position: "relative" }}>
            {webcamActive ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="webcam-video"
              />
            ) : (
              <div className="off">
                <Icon n="cam" s={36} />
                <span>Mempersiapkan Kamera Perangkat…</span>
                <small>Pastikan izin kamera telah diberikan di browser</small>
              </div>
            )}
            <span className="live">● KAMERA AKTIF</span>
          </div>
          <p className="deteksi-hint">Arahkan kamera ke buah kakao dengan pencahayaan memadai.</p>
          <div className="deteksi-actions">
            <button className="btn" onClick={() => onCaptureAndDetect(true)}>
              <Icon n="cam" />
              Ambil Foto &amp; Kalibrasi
            </button>
            <button className="btn ghost" onClick={onToggleFacing}>
              Ganti Kamera ({cameraFacing === "environment" ? "Belakang" : "Depan"})
            </button>
          </div>
        </>
        ) : (
        <div
          className="calib-camera-stage"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            onPickFile({ target: { files: e.dataTransfer.files } });
          }}
        >
          <div className="calib-empty">
            <span className="calib-empty-icon">
              <Icon n="up" s={22} />
            </span>
            <strong>Belum ada gambar dipilih</strong>
            <p>Seret foto ke area ini atau pilih berkas dari galeri/perangkat.</p>
            <span className="calib-empty-disclaimer">
              Panduan posisi buah kakao (bukan lokalisasi AI)
            </span>
            <button className="btn deteksi-primary" onClick={onOpenFilePicker}>
              Pilih Berkas Foto
            </button>
          </div>
        </div>
      )}
      </Card>

      <aside className="deteksi-guide">
        <div className="deteksi-guide-header">
          <span className="deteksi-mini-icon guide-icon"><Icon n="scan" s={18} /></span>
          <div>
            <h2>Alur Deteksi</h2>
            <p>Gunakan sampel yang jelas dan terpampang utuh.</p>
          </div>
        </div>
        <div className="deteksi-steps">
          {[
            ["1", "Ambil Gambar", "Unggah foto atau aktifkan kamera."],
            ["2", "Kalibrasi Area", "Sesuaikan kotak pada satu buah kakao."],
            ["3", "Analisis Maturitas", "Backend menjalankan klasifikasi model."],
          ].map(([number, title, text]) => (
            <div className="deteksi-step" key={number}>
              <span className="step-number">{number}</span>
              <div><h3>{title}</h3><p>{text}</p></div>
            </div>
          ))}
        </div>
        <div className="deteksi-note">
          <span className="deteksi-note-icon"><Icon n="warn" s={16} /></span>
          <div>
            <h3>Panduan Deteksi</h3>
            <p>Gunakan pencahayaan merata dan hindari buah yang saling menutupi.</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
