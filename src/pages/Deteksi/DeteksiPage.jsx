import React, { useState, useRef } from "react";
import { FALLBACK_DETECTION_RESULT } from "../../data/index.js";
import { detectFrameWithAI } from "../../lib/api.js";
import { captureVideoFrameToCanvas } from "../../lib/media.js";
import {
  DEFAULT_CROP_SIZE,
  DEFAULT_IOU_THRESHOLD,
  DEFAULT_CONF_THRESHOLD,
  DEFAULT_MIN_LOGIT,
  DEFAULT_MIN_SIMILARITY,
  LAST_CROP_STORAGE_KEY,
  clamp,
  loadSavedCropSize,
  saveCropSize,
} from "../../lib/calibration.js";
import { useCropCalibration } from "../../hooks/useCropCalibration.js";
import { useWebcamStream } from "../../hooks/useWebcamStream.js";
import { PageHeader, Select } from "../../components/ui/index.js";
import { CaptureStage } from "./CaptureStage.jsx";
import { CalibrationStage } from "./CalibrationStage.jsx";
import { ProcessingStage } from "./ProcessingStage.jsx";
import { ResultStage } from "./ResultStage.jsx";

export function Deteksi({ go, toast, backendStatus }) {
  const [mode, setMode] = useState("Unggah Foto");
  const [st, setSt] = useState("idle");
  const [pr, setPr] = useState(0);
  const [img, setImg] = useState(null);
  const [fileObj, setFileObj] = useState(null);
  const [detectionResult, setDetectionResult] = useState(null);
  const [detectError, setDetectError] = useState(null);
  const [cameraFacing, setCameraFacing] = useState("environment");
  const [saved, setSaved] = useState(false);
  const [iouThreshold, setIouThreshold] = useState(DEFAULT_IOU_THRESHOLD);
  const [confThreshold, setConfThreshold] = useState(DEFAULT_CONF_THRESHOLD);
  const [minLogit, setMinLogit] = useState(DEFAULT_MIN_LOGIT);
  const [minSimilarity, setMinSimilarity] = useState(DEFAULT_MIN_SIMILARITY);

  const videoRef = useRef(null);
  const previewImgRef = useRef(null);
  const resultImgRef = useRef(null);
  const fileInputRef = useRef(null);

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

  const runAnalysis = async (targetFileOrBlob, overrideParams = {}) => {
    const toAnalyze = targetFileOrBlob || fileObj;
    if (!toAnalyze) {
      toast("Silakan pilih atau ambil foto terlebih dahulu.");
      return;
    }

    const savedCrop = loadSavedCropSize(LAST_CROP_STORAGE_KEY, DEFAULT_CROP_SIZE);
    const cropSize = clamp(
      Math.round(overrideParams.cropSize ?? calibration.calibratedCropSize ?? savedCrop),
      80,
      1600
    );
    const stride = clamp(
      Math.round(overrideParams.stride ?? Math.round(cropSize * 0.35)),
      25,
      800
    );
    const nextIou = overrideParams.iouThreshold ?? iouThreshold;
    const nextConf = overrideParams.confThreshold ?? confThreshold;
    const nextMinLogit = clamp(overrideParams.minLogit ?? minLogit, 0, 10);
    const nextMinSimilarity = clamp(
      overrideParams.minSimilarity ?? minSimilarity,
      0,
      1
    );

    saveCropSize(LAST_CROP_STORAGE_KEY, cropSize);

    setDetectError(null);
    setSaved(false);
    setPr(15);
    setSt("proses");

    const timer = setInterval(() => {
      setPr((v) => (v < 85 ? v + 7 : v));
    }, 120);

    try {
      const res = await detectFrameWithAI(toAnalyze, {
        confThreshold: nextConf,
        iouThreshold: nextIou,
        cropSize,
        stride,
        minLogit: nextMinLogit,
        minSimilarity: nextMinSimilarity,
      });
      clearInterval(timer);
      setPr(100);
      setDetectionResult(res);
      setSt("hasil");
    } catch (err) {
      clearInterval(timer);
      console.error("Gagal melakukan deteksi:", err);
      setDetectError(err.message || "Gagal menghubungi server deteksi.");
      setPr(100);
      setDetectionResult(FALLBACK_DETECTION_RESULT);
      setSt("hasil");
      toast("Backend offline: Menampilkan estimasi visual.");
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
        const previewUrl = URL.createObjectURL(blob);
        setImg(previewUrl);
        setFileObj(blob);
        setDetectionResult(null);
        setDetectError(null);
        setSaved(false);
        if (calibrateFirst) {
          setSt("kalibrasi");
        } else {
          const savedCrop = loadSavedCropSize(LAST_CROP_STORAGE_KEY, DEFAULT_CROP_SIZE);
          runAnalysis(blob, {
            cropSize: savedCrop,
            stride: clamp(Math.round(savedCrop * 0.35), 25, 800),
            iouThreshold,
            confThreshold,
            minLogit,
            minSimilarity,
          });
        }
      },
      "image/jpeg",
      0.9
    );
  };

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    if (f) {
      setFileObj(f);
      setImg(URL.createObjectURL(f));
      setDetectionResult(null);
      setDetectError(null);
      setSaved(false);
      setSt("kalibrasi");
    }
    if (e.target && "value" in e.target) {
      e.target.value = "";
    }
  };

  const reset = () => {
    setSt("idle");
    setImg(null);
    setFileObj(null);
    setDetectionResult(null);
    setDetectError(null);
    setSaved(false);
  };

  const startRecalibrate = () => {
    setDetectionResult(null);
    setDetectError(null);
    setSaved(false);
    setSt("kalibrasi");
  };

  return (
    <>
      <PageHeader
        t="Deteksi Kakao"
        s="Ambil foto buah kakao atau unggah gambar, kalibrasikan ukuran buah, lalu deteksi kematangan dengan PyTorch AI Ensemble."
      >
        <Select v="a" on={() => {}} label="Blok" opts={[["a", "Blok A"]]} />
      </PageHeader>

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
          iouThreshold={iouThreshold}
          onIouChange={setIouThreshold}
          confThreshold={confThreshold}
          onConfChange={setConfThreshold}
          minLogit={minLogit}
          onMinLogitChange={setMinLogit}
          minSimilarity={minSimilarity}
          onMinSimilarityChange={setMinSimilarity}
          backendOnline={backendStatus?.online}
          onRunDetection={() => {
            const { calibratedCropSize, autoStride } = calibration.getCalibratedParams();
            runAnalysis(fileObj, {
              cropSize: calibratedCropSize,
              stride: autoStride,
              iouThreshold,
              confThreshold,
              minLogit,
              minSimilarity,
            });
          }}
          onOpenFilePicker={() => fileInputRef.current?.click()}
          onReset={reset}
        />
      )}

      {st === "proses" && <ProcessingStage img={img} progress={pr} />}

      {st === "hasil" && (
        <ResultStage
          img={img}
          resultImgRef={resultImgRef}
          detectionResult={detectionResult}
          detectError={detectError}
          saved={saved}
          backendOnline={backendStatus?.online}
          onRecalibrate={startRecalibrate}
          onSave={() => {
            setSaved(true);
            toast("Hasil deteksi AI berhasil disimpan.");
          }}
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
    </>
  );
}
