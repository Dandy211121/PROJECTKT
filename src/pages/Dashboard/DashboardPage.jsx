import React, { useState, useEffect } from "react";
import { DEFAULT_DASHBOARD_KPIS, HIST } from "../../data/index.js";
import { fetchAnalyticsSummary } from "../../lib/api.js";
import { Icon, Badge, Card, Legend } from "../../components/ui/index.js";
import { DistChart } from "../../components/charts/index.js";
import { KpiGrid, TrendCard, HistoryTable } from "../../components/common/index.js";
import { HeroBanner } from "./HeroBanner.jsx";

export function Dashboard({ go, backendStatus }) {
  const [p, setP] = useState("7 Hari");
  const [liveSummary, setLiveSummary] = useState(null);

  useEffect(() => {
    let mounted = true;
    fetchAnalyticsSummary()
      .then((data) => {
        if (mounted) setLiveSummary(data);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [backendStatus?.online]);

  const kpis = liveSummary
    ? {
        total: liveSummary.total_detected_pods,
        ok: liveSummary.counts.Mature,
        harv: 296,
        raw: liveSummary.counts.Immature,
        over: liveSummary.counts.Overmature,
        bad: 143,
      }
    : DEFAULT_DASHBOARD_KPIS;

  return (
    <>
      <HeroBanner
        backendOnline={backendStatus?.online}
        matureCount={liveSummary ? liveSummary.counts.Mature : 118}
        onOpenMonitor={() => go("monitor")}
      />
      <KpiGrid v={kpis} />
      <div className="row r2">
        <TrendCard p={p} setP={setP} />
        <Card>
          <h3>Distribusi Buah per Blok</h3>
          <p className="sub">7 hari terakhir, menurut tingkat kematangan</p>
          <DistChart />
          <Legend />
        </Card>
      </div>
      <div className="row r3">
        <Card>
          <div className="hd">
            <div>
              <h3>Live Monitor (Kamera Device)</h3>
              <p className="sub">
                Pantau langsung tanaman kakao via webcam / kamera perangkat
              </p>
            </div>
            <Badge c={backendStatus?.online ? "ok" : "off"}>
              {backendStatus?.online ? "AI Backend Aktif" : "Offline"}
            </Badge>
          </div>
          <div className="cam">
            <div className="off" style={{ background: "#16231B" }}>
              <Icon n="vid" s={36} />
              <b>Kamera Perangkat Siaga</b>
              <small>Klik tombol di bawah untuk membuka tayangan kamera langsung</small>
            </div>
            <span className="live">● SIAGA</span>
          </div>
          <div className="cm">
            <div>
              <b>Kamera HP / Webcam</b>
              <small className="mut">Pemindaian AI Real-time (PyTorch Ensemble)</small>
            </div>
            <div>
              <b>Real-time</b>
              <small className="mut">deteksi aktif</small>
            </div>
          </div>
          <button className="btn full" onClick={() => go("monitor")}>
            <Icon n="vid" />
            Buka Live Monitor Device
          </button>
        </Card>
        <Card>
          <div className="hd">
            <div>
              <h3>Riwayat Deteksi Terkini</h3>
              <p className="sub">Hasil tersimpan, bukan tayangan langsung</p>
            </div>
            <button className="btn ghost" onClick={() => go("riwayat")}>
              Lihat Semua
            </button>
          </div>
          <HistoryTable rows={HIST} />
        </Card>
      </div>
    </>
  );
}
