import { SaveDetectionAction } from "../../components/common/SaveDetectionAction.jsx";
import React, { useState, useEffect, useRef } from "react";
import { detectFrameWithAI, fetchCameras, saveCctvSnapshot } from "../../lib/api.js";
import { captureVideoFrameToCanvas } from "../../lib/media.js";
import {
  getCameraCropStorageKey,
  loadSavedCropSize,
  saveCropSize,
} from "../../lib/calibration.js";
import { useCropCalibration } from "../../hooks/useCropCalibration.js";
import { useWebcamStream } from "../../hooks/useWebcamStream.js";
import { Icon, Badge, Card, PageHeader, Select } from "../../components/ui/index.js";
import { LiveVideoPlayer } from "./LiveVideoPlayer.jsx";
import { TelemetrySidebar } from "./TelemetrySidebar.jsx";
import { CameraCalibrationModal } from "./CameraCalibrationModal.jsx";

export function Monitor({ go: _go, backendStatus, toast }) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [facingMode, setFacingMode] = useState("environment");
  const [showOverlay, setShowOverlay] = useState(true);
  const [detections, setDetections] = useState([]);
  const [stats, setStats] = useState({ total: 0, mature: 0, immature: 0, overmature: 0 });
  const [cameraOptions, setCameraOptions] = useState([
    ["device-cam", "Kamera Device"],
  ]);
  const [selectedCameraId, setSelectedCameraId] = useState("device-cam");
  const [camCropSize, setCamCropSize] = useState(() =>
    loadSavedCropSize(getCameraCropStorageKey("device-cam"), null)
  );
  const [snapshotResult, setSnapshotResult] = useState(null);
  const snapshotRequest = useRef(0);
  const [calibratingSnapshotUrl, setCalibratingSnapshotUrl] = useState(null);

  const videoRef = useRef(null);
  const stageRef = useRef(null);
  const camSnapshotImgRef = useRef(null);

  const camStorageKey = getCameraCropStorageKey(selectedCameraId);
  const camCalibration = useCropCalibration(
    camSnapshotImgRef,
    calibratingSnapshotUrl,
    camStorageKey,
    Boolean(calibratingSnapshotUrl)
  );

  const webcam = useWebcamStream({
    enabled: isPlaying,
    facingMode,
    idealFacing: true,
  });

  // Muat daftar kamera CCTV terdaftar dari backend (opsional)
  useEffect(() => {
    let mounted = true;
    fetchCameras()
      .then((cams) => {
        if (mounted && Array.isArray(cams) && cams.length > 0) {
          setCameraOptions([
            ["device-cam", "Kamera Device"],
            ...cams.map((c) => [c.id, c.name || c.id]),
          ]);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [backendStatus?.online]);

  // Periodic AI inference on live video feed (every 2.5 seconds)
  useEffect(() => {
    if (
      !isPlaying ||
      !showOverlay ||
      !webcam.hasPermission ||
      !backendStatus?.aiReady ||
      calibratingSnapshotUrl
    ) {
      return;
    }

    let isCancelled = false;
    let inFlight = false;
    const interval = setInterval(() => {
      const video = videoRef.current;
      if (inFlight || !video || !video.videoWidth || video.readyState < 2) return;

      const canvas = captureVideoFrameToCanvas(video, 640);
      if (!canvas) return;

      inFlight = true;
      canvas.toBlob(
        async (blob) => {
          if (!blob || isCancelled) { inFlight = false; return; }
          try {
            const res = await detectFrameWithAI(blob, {
              cropSize: camCropSize,
              cameraId: selectedCameraId,
              preview: true,
            });
            if (isCancelled) return;
            if (res?.detections) {
              setDetections(res.detections);
              const mature = res.counts?.Mature || 0;
              const immature = res.counts?.Immature || 0;
              const overmature = res.counts?.Overmature || 0;
              setStats({
                total: res.total_detected_regions || res.detections.length,
                mature,
                immature,
                overmature,
              });
            }
          } catch {
            // Lewati frame jika backend sedang sibuk.
          } finally {
            inFlight = false;
          }
        },
        "image/jpeg",
        0.85
      );
    }, 2500);

    return () => {
      isCancelled = true;
      clearInterval(interval);
    };
  }, [
    isPlaying,
    showOverlay,
    webcam.hasPermission,
    backendStatus?.aiReady,
    calibratingSnapshotUrl,
    camCropSize,
    selectedCameraId,
  ]);

  const handleCameraChange = (nextCameraId) => {
    setSelectedCameraId(nextCameraId);
    setCamCropSize(
      loadSavedCropSize(getCameraCropStorageKey(nextCameraId), null)
    );
  };

  const openCameraCalibration = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || video.readyState < 2) {
      toast?.("Kamera belum aktif untuk mengambil snapshot kalibrasi.");
      return;
    }
    const canvas = captureVideoFrameToCanvas(video, 640);
    if (!canvas) return;
    setCalibratingSnapshotUrl(canvas.toDataURL("image/jpeg", 0.92));
  };

  const applyCameraCalibration = () => {
    if (!camCalibration.rect) return;
    const { box, rect } = camCalibration;
    const nextCrop = Math.min(1600, Math.max(80, Math.round(
      Math.sqrt((box.width ?? box.size) * (box.height ?? box.size)) * rect.scaleRatio,
    )));
    saveCropSize(camStorageKey, nextCrop);
    setCamCropSize(nextCrop);
    setCalibratingSnapshotUrl(null);
    toast?.(
      `Kalibrasi kamera (${selectedCameraId}) disimpan: ukuran panduan diperbarui.`
    );
  };

  const takeSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      toast?.("Kamera belum aktif.");
      return;
    }
    const canvas = captureVideoFrameToCanvas(video);
    if (!canvas) return;

    const a = document.createElement("a");
    a.download = `kakao-live-snapshot-${Date.now()}.jpg`;
    a.href = canvas.toDataURL("image/jpeg", 0.9);
    a.click();
    toast?.("Cuplikan foto berhasil diunduh.");

    const request = ++snapshotRequest.current;
    setSnapshotResult(null);
    if (backendStatus?.online) {
      canvas.toBlob(
        async (blob) => {
          if (!blob) return;
          try {
            const response = await saveCctvSnapshot(blob, { cropSize: camCropSize });
            if (request !== snapshotRequest.current) return;
            setSnapshotResult(response.analysis);
            toast?.("Cuplikan telah dianalisis oleh server.");
          } catch (e) {
            if (request === snapshotRequest.current) toast?.(e.message || "Analisis cuplikan gagal.");
          }
        },
        "image/jpeg",
        0.9
      );
    }
  };

  const toggleFullscreen = () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      stageRef.current.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  };

  return (
    <>
      <PageHeader
        t="Live Monitor - Kamera Device"
        s="Tayangan kamera langsung dari perangkat Anda (HP / Webcam) dengan deteksi kematangan kakao real-time berbasis PyTorch AI Ensemble."
      >
        <Select
          v={selectedCameraId}
          on={handleCameraChange}
          label="Pilih Kamera"
          opts={cameraOptions}
        />
        <button className="btn ghost" onClick={openCameraCalibration}>
          <Icon n="scan" s={15} />
          Kalibrasi Kamera
        </button>
        <Badge c={webcam.hasPermission ? "ok" : "raw"}>
          {webcam.hasPermission ? "Kamera Aktif" : "Menunggu Akses Kamera"}
        </Badge>
        <Badge c={backendStatus?.online ? "ok" : "off"}>
          {backendStatus?.online ? "Backend AI Online" : "Backend Terputus"}
        </Badge>
      </PageHeader>

      <div className="kpis k4">
        {[
          ["Status Kamera", webcam.hasPermission ? "Aktif" : "Siaga"],
          ["Kandidat matang", stats.mature],
          ["Mentah", stats.immature],
          ["Terlalu Matang", stats.overmature],
        ].map(([l, n]) => (
          <Card key={l} className="kpi">
            <div className="t">{l}</div>
            <b>{n}</b>
          </Card>
        ))}
      </div>

      <div className="row r3 monitor-panels">
        <LiveVideoPlayer
          stageRef={stageRef}
          videoRef={videoRef}
          isPlaying={isPlaying}
          facingMode={facingMode}
          hasPermission={webcam.hasPermission}
          errorMsg={webcam.errorMsg}
          stream={webcam.stream}
          showOverlay={showOverlay}
          detections={detections}
          onToggleOverlay={() => setShowOverlay((v) => !v)}
          onTogglePlay={() => setIsPlaying((prev) => !prev)}
          onToggleFacing={() => {
            setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
            toast?.("Mengalihkan lensa kamera…");
          }}
          onTakeSnapshot={takeSnapshot}
          onToggleFullscreen={toggleFullscreen}
        />

        <TelemetrySidebar
          stats={stats}
          selectedCameraId={selectedCameraId}
        />
      </div>

      {snapshotResult && <Card>
        <h3>Analisis Cuplikan</h3>
        <p className="sub">{snapshotResult.total_detected_regions} kandidat. Cuplikan berasal dari kamera browser.</p>
        <SaveDetectionAction key={snapshotResult.result_id} result={snapshotResult} label="Simpan Hasil Cuplikan" />
      </Card>}

      <CameraCalibrationModal
        snapshotUrl={calibratingSnapshotUrl}
        selectedCameraId={selectedCameraId}
        snapshotImgRef={camSnapshotImgRef}
        calibration={camCalibration}
        onApply={applyCameraCalibration}
        onClose={() => setCalibratingSnapshotUrl(null)}
      />
    </>
  );
}
