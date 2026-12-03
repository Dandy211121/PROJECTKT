import React from "react";
import { fetchAnalyticsSummary, fetchAnalyticsHistory, fetchCameras } from "../../lib/api.js";
import { useDetectionData } from "../../hooks/useDetectionData.js";
import { Icon, Badge, Card } from "../../components/ui/index.js";
import { KpiGrid } from "../../components/common/index.js";
import { BlockDistributionCard, DetectionTrendCard } from "../../components/common/DetectionAnalytics.jsx";
import { DetectionDataState } from "../../components/common/DetectionDataState.jsx";
import { SavedDetectionTable } from "../../components/common/HistoryTable.jsx";
import { HeroBanner } from "./HeroBanner.jsx";

const loadRecent = (signal) => fetchAnalyticsHistory(5, signal, { savedOnly: true });

export function Dashboard({ go, backendStatus }) {
  const summary = useDetectionData(fetchAnalyticsSummary, backendStatus?.online);
  const recent = useDetectionData(loadRecent, backendStatus?.online);
  const cameras = useDetectionData(fetchCameras, backendStatus?.online);
  const data = summary.data;

  return (
    <div className="dashboard-page">
      <HeroBanner
        backendOnline={backendStatus?.online}
        configuredTrees={data?.total_monitored_trees}
        matureCount={data?.total_detected_pods ? data.counts.Mature : null}
        onOpenMonitor={() => go("monitor")}
      />
      <section className="dashboard-summary" aria-labelledby="dashboard-summary">
        <h2 id="dashboard-summary">Ringkasan Analitik</h2>
        {data?.total_detected_pods > 0 ? (
          <KpiGrid items={[
            ["Kandidat Tersimpan", data.total_detected_pods, "detection"],
            ["Matang", data.counts.Mature, "mature"],
            ["Mentah", data.counts.Immature, "raw"],
            ["Terlalu Matang", data.counts.Overmature, "overmature"],
          ]} />
        ) : (
          <Card>
            <DetectionDataState request={summary} emptyTitle="Belum ada data deteksi">
              Statistik muncul setelah hasil deteksi pertama tersimpan.
            </DetectionDataState>
          </Card>
        )}
      </section>
      <div className="row r2">
        <DetectionTrendCard backendOnline={backendStatus?.online} />
        <BlockDistributionCard request={summary} />
      </div>
      <div className="row r3">
        <Card>
          <div className="hd">
            <div>
              <h3>Monitor Perangkat</h3>
              <p className="sub">Pantau tanaman kakao dari kamera perangkat.</p>
              {cameras.data && <p className="sub">{cameras.data.length} perangkat terdaftar di inventaris.</p>}
            </div>
            <Badge c={backendStatus?.online ? "ok" : "off"}>
              {backendStatus?.online ? "Backend Aktif" : "Backend Offline"}
            </Badge>
          </div>
          <div className="cam">
            <div className="off">
              <Icon n="vid" s={36} />
              <b>Kamera Perangkat Siaga</b>
            </div>
            <span className="live">SIAGA</span>
          </div>
          <button className="btn full dashboard-monitor-button" onClick={() => go("monitor")}>
            <Icon n="vid" />
            Buka Monitor Perangkat
          </button>
        </Card>
        <Card>
          <div className="hd">
            <div>
              <h3>Riwayat Deteksi Terkini</h3>
              <p className="sub">Lima sesi deteksi terbaru yang tersimpan.</p>
            </div>
            <button className="btn ghost" onClick={() => go("riwayat")}>Lihat Semua</button>
          </div>
          {recent.data?.length ? <SavedDetectionTable sessions={recent.data} /> : (
            <DetectionDataState request={recent} emptyTitle="Belum ada riwayat deteksi">
              Riwayat muncul setelah hasil deteksi tersimpan.
            </DetectionDataState>
          )}
        </Card>
      </div>
    </div>
  );
}
