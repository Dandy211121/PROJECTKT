import React, { useEffect, useState, useRef } from "react";
import { detectFrameWithAI } from "../../lib/api.js";
import { captureVideoFrameToCanvas } from "../../lib/media.js";
import { LAST_CROP_STORAGE_KEY } from "../../lib/calibration.js";
import { useCropCalibration } from "../../hooks/useCropCalibration.js";
import { useWebcamStream } from "../../hooks/useWebcamStream.js";
import { Select } from "../../components/ui/index.js";
import { CaptureStage } from "./CaptureStage.jsx";
import { CalibrationStage } from "./CalibrationStage.jsx";
import { ProcessingStage } from "./ProcessingStage.jsx";
import { ResultStage } from "./ResultStage.jsx";

export function Deteksi({ go, toast, backendStatus }) {
  const [mode, setMode] = useState("Unggah Foto");
  const [st, setSt] = useState("idle");
  const [img, setImg] = useState(null);
  const [fileObj, setFileObj] = useState(null);
  const [detectionResult, setDetectionResult] = useState(null);
  const [detectError, setDetectError] = useState(null);
  const [cameraFacing, setCameraFacing] = useState("environment");

  const videoRef = useRef(null);
  const previewImgRef = useRef(null);
  const resultImgRef = useRef(null);
  const fileInputRef = useRef(null);
  const analysisRequestRef = useRef(0);
  const analyzingRef = useRef(false);

  useEffect(() => () => {
    if (img) URL.revokeObjectURL(img);
  }, [img]);

  const calibration = useCropCalibration(
    previewImgRef,
    img,
    LAST_CROP_STORAGE_KEY,
    st === "kalibrasi"
  );

  const webcam = useWebcamStream({
    enabled: mode === "Kamera Langsung" && st === "idle",
    facingMode: cameraFacing,
  });

  const runAnalysis = async (targetFileOrBlob, calibrationBox) => {
    if (analyzingRef.current) return;
    const toAnalyze = targetFileOrBlob || fileObj;
    if (!toAnalyze) {
      toast("Silakan pilih atau ambil foto terlebih dahulu.");
      return;
    }
    analyzingRef.current = true;
    const requestId = ++analysisRequestRef.current;

    setDetectError(null);
    setSt("proses");

    try {
      const res = await detectFrameWithAI(toAnalyze, { calibration: calibrationBox });
      if (requestId !== analysisRequestRef.current) return;
      setDetectionResult(res);
      setSt("hasil");
    } catch (err) {
      if (requestId !== analysisRequestRef.current) return;
      console.error("Gagal melakukan deteksi:", err);
      setDetectError(err.message || "Gagal menghubungi server deteksi.");
      setDetectionResult(null);
      setSt("hasil");
      toast("Deteksi gagal.");
    } finally {
      if (requestId === analysisRequestRef.current) analyzingRef.current = false;
    }
  };

  const captureWebcamAndDetect = (calibrateFirst = true) => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      toast("Kamera belum siap, silakan tunggu sejenak.");
      return;
    }

    const canvas = captureVideoFrameToCanvas(video);
    if (!canvas) return;

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        analysisRequestRef.current += 1;
        const previewUrl = URL.createObjectURL(blob);
        setImg(previewUrl);
        setFileObj(blob);
        setDetectionResult(null);
        setDetectError(null);
        if (calibrateFirst) {
          setSt("kalibrasi");
        } else {
          runAnalysis(blob);
        }
      },
      "image/jpeg",
      0.9
    );
  };

  const pickFile = async (e) => {
    const f = e.target.files?.[0];
    if (e.target && "value" in e.target) {
      e.target.value = "";
    }
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) {
      toast("Pilih berkas gambar JPG, PNG, atau WebP.");
      return;
    }
    const requestId = ++analysisRequestRef.current;
    const previewUrl = URL.createObjectURL(f);
    const preview = new Image();
    preview.src = previewUrl;
    try {
      await preview.decode();
    } catch {
      URL.revokeObjectURL(previewUrl);
      if (requestId === analysisRequestRef.current) toast("Gambar tidak dapat dibuka.");
      return;
    }
    if (requestId !== analysisRequestRef.current) {
      URL.revokeObjectURL(previewUrl);
      return;
    }
    setFileObj(f);
    setImg(previewUrl);
    setDetectionResult(null);
    setDetectError(null);
    setSt("kalibrasi");
  };

  const reset = () => {
    analysisRequestRef.current += 1;
    analyzingRef.current = false;
    setSt("idle");
    setImg(null);
    setFileObj(null);
    setDetectionResult(null);
    setDetectError(null);
  };

  const startRecalibrate = () => {
    analysisRequestRef.current += 1;
    setDetectionResult(null);
    setDetectError(null);
    setSt("kalibrasi");
  };

  return (
    <div className="deteksi-page">
      <div className="deteksi-header">
        <div>
          <span className="eyebrow">Sliding Window &amp; Ensemble Kematangan</span>
          <h1>Deteksi Kematangan Kakao</h1>
          <p className="sub">
            Ambil atau unggah gambar kakao, sesuaikan area kalibrasi, lalu analisis kematangan dengan ensemble maturity.
          </p>
        </div>
        <div className="deteksi-header-meta">
          <div className="deteksi-field">
            <span>Blok Kebun</span>
            <Select
              v="Umum"
              on={() => {}}
              label="Blok Kebun"
              opts={[["Umum", "Umum"]]}
            />
          </div>
          <div className="deteksi-service-pills">
            <span className="deteksi-status" data-ready={Boolean(backendStatus?.online)}>
              API {backendStatus?.online ? "terhubung" : "offline"}
            </span>
            <span className="deteksi-status" data-ready={Boolean(backendStatus?.aiReady)}>
              Deteksi {backendStatus?.aiReady ? "siap" : "belum siap"}
            </span>
            <span className="deteksi-status" data-ready={backendStatus?.modelStatus?.database?.status === "ready"}>
              Database {backendStatus?.modelStatus?.database?.status === "ready" ? "siap" : "belum tersedia"}
            </span>
          </div>
        </div>
      </div>

      {st === "idle" && (
        <CaptureStage
          mode={mode}
          onModeChange={setMode}
          webcamActive={webcam.isActive}
          webcamStream={webcam.stream}
          videoRef={videoRef}
          cameraFacing={cameraFacing}
          onToggleFacing={() =>
            setCameraFacing((f) => (f === "environment" ? "user" : "environment"))
          }
          onCaptureAndDetect={captureWebcamAndDetect}
          onPickFile={pickFile}
          onOpenFilePicker={() => fileInputRef.current?.click()}
          backendOnline={backendStatus?.online}
        />
      )}

      {st === "kalibrasi" && img && (
        <CalibrationStage
          img={img}
          previewImgRef={previewImgRef}
          calibration={calibration}
          backendOnline={backendStatus?.online}
          onRunDetection={() => {
            const renderedWidth = calibration.rect?.renderedWidth;
            const renderedHeight = calibration.rect?.renderedHeight;
            if (!renderedWidth || !renderedHeight) {
              toast("Kotak kalibrasi belum siap.");
              return;
            }
            const roi = {
              x: calibration.box.x / renderedWidth,
              y: calibration.box.y / renderedHeight,
              width: (calibration.box.width ?? calibration.box.size) / renderedWidth,
              height: (calibration.box.height ?? calibration.box.size) / renderedHeight,
            };
            runAnalysis(fileObj, roi);
          }}
          onOpenFilePicker={() => fileInputRef.current?.click()}
          onReset={reset}
          onRunWithoutCalibration={() => runAnalysis(fileObj)}
        />
      )}

      {st === "proses" && <ProcessingStage img={img} />}

      {st === "hasil" && (
        <ResultStage
          img={img}
          resultImgRef={resultImgRef}
          detectionResult={detectionResult}
          detectError={detectError}
          backendOnline={backendStatus?.online}
          onRecalibrate={startRecalibrate}
          onReset={reset}
          onGoAnalisis={() => go("analisis")}
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={pickFile}
      />
    </div>
  );
}
