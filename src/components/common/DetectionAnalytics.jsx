import React, { useState } from "react";
import { C, NM } from "../../data/index.js";
import { fetchAnalyticsTrend } from "../../lib/api.js";
import { formatNumber } from "../../lib/format.js";
import { useDetectionData } from "../../hooks/useDetectionData.js";
import { Card, Tabs } from "../ui/index.js";
import { TrendChart } from "../charts/TrendChart.jsx";
import { DetectionDataState } from "./DetectionDataState.jsx";

export const MATURITY_CLASSES = [
  ["Mature", "ok"],
  ["Immature", "raw"],
  ["Overmature", "over"],
];

const PERIODS = { "24 Jam": "24h", "7 Hari": "7d", "30 Hari": "30d", "6 Bulan": "6m" };
const loadTrend = (signal, period) => fetchAnalyticsTrend(period, signal);
const sumCounts = (counts) => MATURITY_CLASSES.reduce((total, [name]) => total + counts[name], 0);

export function MaturityLegend() {
  return (
    <div className="leg">
      {MATURITY_CLASSES.map(([name, key]) => (
        <span key={name}><i style={{ background: C[key] }} />{NM[key]}</span>
      ))}
    </div>
  );
}

export function DetectionTrendCard({ backendOnline, sessions = false }) {
  const [period, setPeriod] = useState(sessions ? "30 Hari" : "7 Hari");
  const request = useDetectionData(loadTrend, backendOnline, PERIODS[period]);
  const buckets = request.data?.trend ?? [];
  const hasData = buckets.some((row) => sessions ? row.sessions > 0 : sumCounts(row.counts) > 0);
  const dateOptions = period === "24 Jam" ? { hour: "2-digit", minute: "2-digit" }
    : period === "6 Bulan" ? { month: "short", year: "2-digit" }
      : { day: "numeric", month: "short" };
  const dateFormat = new Intl.DateTimeFormat("id-ID", {
    ...dateOptions,
    timeZone: request.data?.time_zone,
  });
  const labels = buckets.map(({ bucket }) => dateFormat.format(new Date(bucket)));
  const amounts = buckets.map((row) => row.sessions);
  const series = Object.fromEntries(MATURITY_CLASSES.map(([name, key]) => [
    key, buckets.map((row) => row.counts[name]),
  ]));

  return (
    <Card className={sessions ? "phase3e-analysis-trend-card" : "detection-chart-card"}>
      <div className="hd">
        <div>
          <h3>{sessions ? "Tren sesi deteksi" : "Tren Kematangan Kakao"}</h3>
          <p className="sub">
            {sessions ? "Jumlah sesi deteksi tersimpan per periode." : "Jumlah kandidat tersimpan per kategori kematangan."}
          </p>
        </div>
        {sessions ? (
          <label className="analysis-period-control">
            <span>Periode</span>
            <select className="sel" value={period} onChange={(event) => setPeriod(event.target.value)}>
              {Object.keys(PERIODS).map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
        ) : <Tabs v={period} items={Object.keys(PERIODS)} on={setPeriod} />}
      </div>
      {!hasData ? (
        <DetectionDataState request={request} emptyTitle="Belum ada data tren" icon="chart">
          Belum ada deteksi tersimpan pada periode ini.
        </DetectionDataState>
      ) : sessions ? <SessionTrend labels={labels} amounts={amounts} /> : (
        <>
          <TrendChart key={period} s={series} labels={labels} categories={MATURITY_CLASSES.map(([, key]) => key)} />
          <MaturityLegend />
        </>
      )}
    </Card>
  );
}

function SessionTrend({ labels, amounts }) {
  const step = Math.max(1, Math.ceil(Math.max(...amounts) / 4));
  const maximum = Math.ceil(Math.max(...amounts) / step) * step;
  const ticks = Array.from({ length: maximum / step + 1 }, (_, index) => maximum - index * step);
  return (
    <div className="phase3e-chart-scroll" tabIndex={0} aria-label="Grafik sesi deteksi">
      <div className="phase3e-chart" style={{ minWidth: `${Math.max(360, labels.length * 44 + 48)}px` }}>
        <div className="phase3e-y-axis" aria-hidden="true">
          {ticks.map((tick) => <span key={tick}>{tick}</span>)}
        </div>
        <div className="phase3e-trend-plot">
          <div className="phase3e-chart-grid" aria-hidden="true">
            {ticks.map((tick) => <span key={tick} />)}
          </div>
          {labels.map((label, index) => (
            <div className="phase3e-trend-column" key={index} title={`${label} · ${amounts[index]} sesi`}>
              <div className="phase3e-trend-bar-wrap">
                {amounts[index] > 0 && <i style={{ height: `${amounts[index] / maximum * 100}%` }} />}
              </div>
              <small>{label}</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BlockDistributionCard({ request }) {
  const blocks = (request.data?.blocks ?? []).map((block) => ({ ...block, total: sumCounts(block.counts) }))
    .filter((block) => block.total > 0);
  const maximum = Math.max(1, ...blocks.map((block) => block.total));
  return (
    <Card className="detection-chart-card">
      <h3>Distribusi Buah per Blok</h3>
      <p className="sub">Jumlah deteksi menurut blok kebun.</p>
      {blocks.length ? (
        <div className="dashboard-distribution-chart">
          {blocks.map(({ id, name, counts, total }) => (
            <div className="bar" key={id ?? "general"}>
              <span title={name ?? "Tanpa blok"}>{name ?? "Tanpa blok"}</span>
              <div className="tr">
                {MATURITY_CLASSES.map(([maturity, key]) => counts[maturity] > 0 && (
                  <i key={key} tabIndex={0} style={{ width: `${counts[maturity] / maximum * 100}%`, background: C[key] }}
                    title={`${NM[key]} · ${counts[maturity]} kandidat`}
                    aria-label={`${name ?? "Tanpa blok"}, ${NM[key]}, ${counts[maturity]} kandidat`} />
                ))}
              </div>
              <em>{formatNumber(total)}</em>
            </div>
          ))}
          <MaturityLegend />
        </div>
      ) : (
        <DetectionDataState request={request} emptyTitle="Belum ada distribusi" icon="leaf">
          Distribusi muncul setelah hasil deteksi tersimpan.
        </DetectionDataState>
      )}
    </Card>
  );
}
