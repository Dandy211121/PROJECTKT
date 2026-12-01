import React, { useState, useEffect, useRef } from "react";
import { CAMS } from "../../data/index.js";
import { detectFrameWithAI, fetchCameras, saveCctvSnapshot } from "../../lib/api.js";
import { captureVideoFrameToCanvas } from "../../lib/media.js";
import {
  DEFAULT_CROP_SIZE,
  DEFAULT_IOU_THRESHOLD,
  DEFAULT_CONF_THRESHOLD,
  DEFAULT_MIN_LOGIT,
  DEFAULT_MIN_SIMILARITY,
  clamp,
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
    ...CAMS.map((c) => [c.id, `${c.id} (Blok ${c.b})`]),
  ]);
  const [selectedCameraId, setSelectedCameraId] = useState("device-cam");
  const [camCropSize, setCamCropSize] = useState(() =>
    loadSavedCropSize(getCameraCropStorageKey("device-cam"), DEFAULT_CROP_SIZE)
  );
  const [camIou, setCamIou] = useState(DEFAULT_IOU_THRESHOLD);
  const [camConf, setCamConf] = useState(DEFAULT_CONF_THRESHOLD);
  const [camMinLogit, setCamMinLogit] = useState(DEFAULT_MIN_LOGIT);
  const [camMinSimilarity, setCamMinSimilarity] = useState(DEFAULT_MIN_SIMILARITY);
  const [calibratingSnapshotUrl, setCalibratingSnapshotUrl] = useState(null);

  const videoRef = useRef(null);
  const stageRef = useRef(null);
  const camSnapshotImgRef = useRef(null);

  const camStride = clamp(Math.round(camCropSize * 0.35), 25, 800);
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
      !backendStatus?.online ||
      calibratingSnapshotUrl
    ) {
      return;
    }

    let isCancelled = false;
    const interval = setInterval(() => {
      const video = videoRef.current;
      if (!video || !video.videoWidth || video.readyState < 2) return;

      const canvas = captureVideoFrameToCanvas(video, 640);
      if (!canvas) return;

      canvas.toBlob(
        async (blob) => {
          if (!blob || isCancelled) return;
          try {
            const res = await detectFrameWithAI(blob, {
              confThreshold: camConf,
              iouThreshold: camIou,
              cropSize: camCropSize,
              stride: camStride,
              minLogit: camMinLogit,
              minSimilarity: camMinSimilarity,
              cameraId: selectedCameraId,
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
            // Lewati frame jika backend sedang sibuk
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
    backendStatus?.online,
    calibratingSnapshotUrl,
    camCropSize,
    camStride,
    camIou,
    camConf,
    camMinLogit,
    camMinSimilarity,
    selectedCameraId,
  ]);

  const handleCameraChange = (nextCameraId) => {
    setSelectedCameraId(nextCameraId);
    setCamCropSize(
      loadSavedCropSize(getCameraCropStorageKey(nextCameraId), DEFAULT_CROP_SIZE)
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
    const { calibratedCropSize: nextCrop, autoStride } =
      camCalibration.getCalibratedParams();
    saveCropSize(camStorageKey, nextCrop);
    setCamCropSize(nextCrop);
    setCalibratingSnapshotUrl(null);
    toast?.(
      `Kalibrasi kamera (${selectedCameraId}) disimpan: ${nextCrop} px (Stride ${autoStride} px).`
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

    // Kirim snapshot ke server AI (#7 /api/v1/cctv/snapshot) jika backend aktif
    if (backendStatus?.online) {
      canvas.toBlob(
        async (blob) => {
          if (!blob) return;
          try {
            await saveCctvSnapshot(blob);
            toast?.("Snapshot dicatat ke server AI (#7 /api/v1/cctv/snapshot).");
          } catch (e) {
            console.warn("Gagal simpan snapshot ke backend:", e);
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
          ["Siap Panen (Matang)", stats.mature],
          ["Mentah", stats.immature],
          ["Terlalu Matang", stats.overmature],
        ].map(([l, n]) => (
          <Card key={l} className="kpi">
            <div className="t">{l}</div>
            <b>{n}</b>
          </Card>
        ))}
      </div>

      <div className="row r3">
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
          camCropSize={camCropSize}
          camStride={camStride}
          camIou={camIou}
          camConf={camConf}
          camMinLogit={camMinLogit}
          camMinSimilarity={camMinSimilarity}
        />
      </div>

      <CameraCalibrationModal
        snapshotUrl={calibratingSnapshotUrl}
        selectedCameraId={selectedCameraId}
        snapshotImgRef={camSnapshotImgRef}
        calibration={camCalibration}
        camIou={camIou}
        onIouChange={setCamIou}
        camConf={camConf}
        onConfChange={setCamConf}
        camMinLogit={camMinLogit}
        onMinLogitChange={setCamMinLogit}
        camMinSimilarity={camMinSimilarity}
        onMinSimilarityChange={setCamMinSimilarity}
        onApply={applyCameraCalibration}
        onClose={() => setCalibratingSnapshotUrl(null)}
      />
    </>
  );
}
