import React, { useEffect } from "react";
import { Icon, Card } from "../../components/ui/index.js";
import { DetectionBoxesOverlay } from "../../components/common/index.js";

export function LiveVideoPlayer({
  stageRef,
  videoRef,
  isPlaying,
  facingMode,
  hasPermission,
  errorMsg,
  stream,
  showOverlay,
  detections,
  onToggleOverlay,
  onTogglePlay,
  onToggleFacing,
  onTakeSnapshot,
  onToggleFullscreen,
}) {
  useEffect(() => {
    if (isPlaying && stream && videoRef.current && videoRef.current.srcObject !== stream) {
      videoRef.current.srcObject = stream;
    }
  }, [isPlaying, stream, videoRef]);

  return (
    <Card style={{ padding: "16px" }}>
      <div className="player-stage" ref={stageRef}>
        {isPlaying ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`webcam-video ${facingMode === "user" ? "mirror" : ""}`}
          />
        ) : (
          <div className="player-notice">
            <Icon n="vid" s={42} />
            <b>Tayangan Kamera Dijeda</b>
            <small>Tekan tombol Putar untuk melanjutkan streaming kamera perangkat</small>
          </div>
        )}

        {!hasPermission && isPlaying && (
          <div className="player-notice">
            <Icon n="cam" s={42} />
            <b>{errorMsg || "Mempersiapkan Kamera Perangkat…"}</b>
            <small>Pastikan Anda telah memberikan izin akses webcam / kamera browser.</small>
          </div>
        )}

        {isPlaying && showOverlay && <DetectionBoxesOverlay detections={detections} />}

        <div className="player-topbar">
          <span className="player-live-tag">
            <i className="player-dot" />
            LIVE DEVICE CAMERA
          </span>
          <button
            className={`player-ctrl-btn ${showOverlay ? "active" : ""}`}
            onClick={onToggleOverlay}
            title="Aktifkan/nonaktifkan bounding box deteksi AI"
          >
            <Icon n="scan" s={14} />
            AI Bounding Box: {showOverlay ? "ON" : "OFF"}
          </button>
        </div>

        <div className="player-bottombar">
          <div className="player-ctrl-group">
            <button
              className="player-ctrl-btn"
              onClick={onTogglePlay}
              title={isPlaying ? "Jeda Kamera" : "Putar Kamera"}
            >
              <Icon n={isPlaying ? "pause" : "play"} s={14} />
              {isPlaying ? "Jeda" : "Mulai"}
            </button>
            <button
              className="player-ctrl-btn"
              onClick={onToggleFacing}
              title="Ganti Lensa Kamera"
            >
              <Icon n="refresh" s={14} />
              {facingMode === "environment" ? "Kamera Belakang" : "Kamera Depan"}
            </button>
          </div>

          <div className="player-ctrl-group">
            <button
              className="player-ctrl-btn"
              onClick={onTakeSnapshot}
              title="Ambil Cuplikan Frame"
            >
              <Icon n="cam" s={14} />
              Cuplikan
            </button>
            <button
              className="player-ctrl-btn"
              onClick={onToggleFullscreen}
              title="Mode Layar Penuh"
            >
              <Icon n="vid" s={14} />
              Fullscreen
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
}
