import React from "react";
import { Card, PageHeader } from "../../components/ui/index.js";
import { KpiGrid } from "../../components/common/index.js";
import { DetectionDataState } from "../../components/common/DetectionDataState.jsx";
import { DetectionTrendCard, MATURITY_CLASSES } from "../../components/common/DetectionAnalytics.jsx";
import { useDetectionData } from "../../hooks/useDetectionData.js";
import { fetchAnalyticsSummary } from "../../lib/api.js";
import { formatNumber } from "../../lib/format.js";
import { C, NM } from "../../data/index.js";

export function Analisis({ backendStatus }) {
  const summary = useDetectionData(fetchAnalyticsSummary, backendStatus?.online);
  const data = summary.data;
  const max = Math.max(1, ...Object.values(data?.counts ?? {}));

  return (
    <div className="phase3e-analysis-page">
      <PageHeader
        t="Analisis Hasil Deteksi"
        s="Tinjau kematangan, tingkat keyakinan model, dan tren dari hasil deteksi tersimpan."
      />
      {data ? (
        <KpiGrid items={[
          ["Sesi Tersimpan", data.total_sessions, "detection"],
          ["Mentah", data.counts.Immature, "raw"],
          ["Matang", data.counts.Mature, "mature"],
          ["Terlalu Matang", data.counts.Overmature, "overmature"],
        ]} />
      ) : (
        <Card>
          <DetectionDataState request={summary} emptyTitle="Belum ada ringkasan analitik">
            Ringkasan muncul setelah hasil deteksi tersimpan.
          </DetectionDataState>
        </Card>
      )}
      <div className="row r2 phase3e-analysis-grid">
        <Card>
          <h3>Distribusi Kelas Kematangan</h3>
          {data?.legacy_sessions > 0 && <p className="sub">{data.legacy_sessions} sesi lama tersedia di Riwayat.</p>}
          <p className="sub">Jumlah kandidat pada setiap kategori dari seluruh sesi tersimpan.</p>
          {data ? MATURITY_CLASSES.map(([name, key]) => (
            <div className="phase3e-bar-row" key={name}>
              <span>{NM[key]}</span>
              <div className="phase3e-bar-track" aria-hidden="true">
                <i style={{ width: `${data.counts[name] / max * 100}%`, background: C[key] }} />
              </div>
              <b className="phase3e-bar-value">
                <span>{formatNumber(data.counts[name])}</span>
                {data.total_detected_pods > 0 && <small>{formatNumber(data.percentages[name])}%</small>}
              </b>
            </div>
          )) : <p className="phase3e-empty">Distribusi belum dapat dimuat.</p>}
        </Card>
        <Card>
          <h3>Keyakinan Model</h3>
          <p className="sub">Rata-rata confidence klasifikasi pada hasil tersimpan.</p>
          <strong className="phase3e-confidence">
            {data?.classifier_confidence?.average == null ? "—" :
              `${formatNumber(Number(data.classifier_confidence.average.toFixed(1)))}%`}
          </strong>
          {data && <p className="sub">Dihitung dari {formatNumber(data.classifier_confidence.samples)} hasil dengan confidence valid.</p>}
        </Card>
      </div>
      <DetectionTrendCard backendOnline={backendStatus?.online} sessions />
    </div>
  );
}
