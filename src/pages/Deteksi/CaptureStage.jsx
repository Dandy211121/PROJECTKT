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
    <Card className="work">
      <Tabs v={mode} items={["Unggah Foto", "Kamera Langsung"]} on={onModeChange} />

      {mode === "Kamera Langsung" ? (
        <>
          <div className="cam big" style={{ position: "relative" }}>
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
          <p className="sub">
            Arahkan kamera ke buah kakao di pohon dengan pencahayaan memadai. Backend Status:{" "}
            <Badge c={backendOnline ? "ok" : "off"}>
              {backendOnline ? "AI Backend Online" : "Backend Terputus"}
            </Badge>
          </p>
          <div className="acts c">
            <button className="btn" onClick={() => onCaptureAndDetect(true)}>
              <Icon n="cam" />
              Ambil Foto &amp; Kalibrasi
            </button>
            <button className="btn ghost" onClick={() => onCaptureAndDetect(false)}>
              <Icon n="scan" />
              Langsung Analisis AI
            </button>
            <button className="btn ghost" onClick={onToggleFacing}>
              Ganti Kamera ({cameraFacing === "environment" ? "Belakang" : "Depan"})
            </button>
          </div>
        </>
      ) : (
        <div
          className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            onPickFile({ target: { files: e.dataTransfer.files } });
          }}
        >
          <Icon n="up" s={34} />
          <h3>Unggah Foto Buah Kakao</h3>
          <p className="sub">
            Seret foto buah kakao ke sini atau klik tombol untuk memilih dari galeri / berkas.
            Format JPG, JPEG, PNG.
          </p>
          <button className="btn" onClick={onOpenFilePicker}>
            Pilih Berkas Foto
          </button>
        </div>
      )}
    </Card>
  );
}
