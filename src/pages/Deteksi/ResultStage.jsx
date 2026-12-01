import React from "react";
import { Icon, Badge, Card } from "../../components/ui/index.js";
import { Closeup } from "../../components/illustrations/index.js";
import { DetectionBoxesOverlay } from "../../components/common/index.js";

export function ResultStage({
  img,
  resultImgRef,
  resultRect,
  detectionResult,
  detectError,
  saved,
  backendOnline,
  onRecalibrate,
  onSave,
  onReset,
  onGoAnalisis,
}) {
  const matureCount = detectionResult?.counts?.Mature ?? 0;
  const immatureCount = detectionResult?.counts?.Immature ?? 0;
  const overmatureCount = detectionResult?.counts?.Overmature ?? 0;
  const totalCount =
    detectionResult?.total_detected_regions ??
    matureCount + immatureCount + overmatureCount;

  return (
    <div className="row r2">
      <Card>
        <div className="cam big" style={{ position: "relative" }}>
          {img ? (
            <div className="ai-frame-wrap">
              <img
                ref={resultImgRef}
                src={img}
                alt="Hasil Deteksi Kakao"
                className="ai-frame-img"
              />
              <DetectionBoxesOverlay
                detections={detectionResult?.detections || []}
                rect={resultRect}
                wrapped
              />
            </div>
          ) : (
            <Closeup />
          )}
        </div>
        <div className="cal-result-toolbar">
          <p className="sub" style={{ margin: 0 }}>
            Bounding box otomatis dibuat oleh model PyTorch AI Ensemble backend.
          </p>
          <button className="btn ghost" onClick={onRecalibrate}>
            <Icon n="scan" s={15} />
            Kalibrasi Ulang
          </button>
        </div>
      </Card>

      <Card>
        <div className="hd">
          <div>
            <h3>Hasil Deteksi AI</h3>
            <p className="sub">Analisis Posisi &amp; Kematangan Buah Kakao</p>
          </div>
          <Badge c={backendOnline ? "ok" : "raw"}>
            {backendOnline ? "AI Terhubung" : "Fallback"}
          </Badge>
        </div>

        <div className="big-n">
          {totalCount}
          <small> buah terdeteksi</small>
        </div>

        <div className="sen">
          <div className="n">
            <Badge c="ok">Matang Sempurna</Badge>
          </div>
          <b className="val">{matureCount}</b>
        </div>

        <div className="sen">
          <div className="n">
            <Badge c="raw">Mentah</Badge>
          </div>
          <b className="val">{immatureCount}</b>
        </div>

        <div className="sen">
          <div className="n">
            <Badge c="over">Terlalu Matang</Badge>
          </div>
          <b className="val">{overmatureCount}</b>
        </div>

        {detectError && (
          <div className="note warn" style={{ marginBottom: "12px" }}>
            <Icon n="warn" />
            <div>
              <b>Pemberitahuan Model Backend</b>
              <small>{detectError}</small>
            </div>
          </div>
        )}

        {saved && (
          <div className="note ok">
            <Icon n="check" />
            <div>
              <b>Hasil tersimpan</b>
              <small>
                Hasil deteksi telah tersimpan ke dalam riwayat perkebunan.
              </small>
            </div>
          </div>
        )}

        <div className="acts col">
          <button className="btn" disabled={saved} onClick={onSave}>
            Simpan Hasil Deteksi
          </button>
          <button className="btn ghost" onClick={onReset}>
            Deteksi Ulang
          </button>
          <button className="btn ghost" onClick={onGoAnalisis}>
            Lihat Analisis Panen
          </button>
        </div>
      </Card>
    </div>
  );
}
