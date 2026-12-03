import React from "react";
import { SaveDetectionAction } from "../../components/common/SaveDetectionAction.jsx";
import { Icon, Badge, Card } from "../../components/ui/index.js";
import { Closeup } from "../../components/illustrations/index.js";
import { DetectionBoxesOverlay } from "../../components/common/index.js";

export function ResultStage({
  img,
  resultImgRef,
  detectionResult,
  detectError,
  backendOnline,
  onRecalibrate,
  onReset,
  onGoAnalisis,
}) {
  const matureCount = detectionResult?.counts?.Mature ?? 0;
  const immatureCount = detectionResult?.counts?.Immature ?? 0;
  const overmatureCount = detectionResult?.counts?.Overmature ?? 0;
  const totalCount =
    detectionResult?.total_detected_regions ??
    matureCount + immatureCount + overmatureCount;
  const canSave = detectionResult?.save_eligible && detectionResult?.persistence_available;

  return (
    <div className="deteksi-result-view">
      <Card className="detection-result-card result-visual-column">
        {img ? (
          <div className="cam big ai-preview-container">
            <div className="ai-img-stage">
              <img
                ref={resultImgRef}
                src={img}
                alt="Hasil Deteksi Kakao"
                className="ai-frame-img"
              />
              <DetectionBoxesOverlay
                detections={detectionResult?.detections || []}
                wrapped
              />
            </div>
          </div>
        ) : (
          <div className="cam big">
            <Closeup />
          </div>
        )}
        <div className="cal-result-toolbar">
          <p className="sub" style={{ margin: 0 }}>
            Kotak menandai kandidat yang diterima setelah penyaringan.
          </p>
          <button className="btn ghost" onClick={onRecalibrate}>
            <Icon n="scan" s={15} />
            Kalibrasi Ulang
          </button>
        </div>
      </Card>

      <Card className="detection-result-card result-summary-column">
        <div className="hd">
          <div>
            <h3>Hasil Deteksi AI</h3>
            <p className="sub">Analisis Posisi &amp; Kematangan Buah Kakao</p>
          </div>
          <Badge c={backendOnline ? "ok" : "raw"}>
            {backendOnline ? "Backend Terhubung" : "Backend Terputus"}
          </Badge>
        </div>

        {!detectError && (
          <>
            <div className="big-n">
              {totalCount}
              <small> kandidat buah</small>
            </div>
            <div className="sen">
              <div className="n"><Badge c="ok">Matang Sempurna</Badge></div>
              <b className="val">{matureCount}</b>
            </div>
            <div className="sen">
              <div className="n"><Badge c="raw">Mentah</Badge></div>
              <b className="val">{immatureCount}</b>
            </div>
            <div className="sen">
              <div className="n"><Badge c="over">Terlalu Matang</Badge></div>
              <b className="val">{overmatureCount}</b>
            </div>
          </>
        )}

        {detectError && (
          <div className="note warn" style={{ marginBottom: "12px" }}>
            <Icon n="warn" />
            <div>
              <b>Pemberitahuan Model Backend</b>
              <small>{detectError}</small>
            </div>
          </div>
        )}

        {detectionResult && !canSave && (
          <div className="note warn" style={{ marginBottom: "12px" }}>
            <Icon n="warn" />
            <div>
              <b>{totalCount ? "Penyimpanan belum tersedia" : "Tidak ada kandidat yang lolos"}</b>
              <small>
                {totalCount
                  ? (detectionResult.database_available ? "Penyimpanan menunggu integrasi database." : "Database belum tersedia.")
                  : "Periksa ukuran kalibrasi, jarak kamera, dan pencahayaan sebelum mencoba kembali."}
              </small>
            </div>
          </div>
        )}

        <div className="acts col">
          <SaveDetectionAction key={detectionResult?.result_id} result={detectionResult} />
          <button className="btn ghost" onClick={onReset}>
            Deteksi Ulang
          </button>
          <button className="btn ghost" onClick={onGoAnalisis}>
            Lihat Analisis Deteksi
          </button>
        </div>
      </Card>
    </div>
  );
}
