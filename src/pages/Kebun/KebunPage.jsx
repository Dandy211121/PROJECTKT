import React from "react";
import { Card, Icon, PageHeader } from "../../components/ui/index.js";
import { DetectionDataState } from "../../components/common/DetectionDataState.jsx";
import { MATURITY_CLASSES } from "../../components/common/DetectionAnalytics.jsx";
import { NM } from "../../data/index.js";
import { fetchAnalyticsSummary } from "../../lib/api.js";
import { useDetectionData } from "../../hooks/useDetectionData.js";
import { formatNumber } from "../../lib/format.js";

export function Kebun({ backendStatus }) {
  const summary = useDetectionData(fetchAnalyticsSummary, backendStatus?.online);
  const blocks = summary.data?.blocks?.filter((block) => block.id !== null) ?? [];
  return (
    <div className="phase3e-garden-page">
      <PageHeader t="Kebun dan Blok" s="Lihat rekap deteksi yang terhubung ke blok kebun." />
      {blocks.length ? (
        <div className="phase3e-garden-grid">
          {blocks.map(({ id, name, counts }) => (
            <Card className="phase3e-garden-card" key={id}>
              <div className="phase3e-garden-card-heading">
                <span className="phase3e-garden-icon"><Icon n="leaf" s={18} /></span>
                <h3>{name}</h3>
              </div>
              <div className="phase3e-garden-total">
                <b>{formatNumber(Object.values(counts).reduce((total, count) => total + count, 0))}</b>
                <span> kandidat tersimpan</span>
              </div>
              <div className="phase3e-garden-breakdown">
                {MATURITY_CLASSES.map(([maturity, key]) => (
                  <span key={key}>{NM[key]} <b>{formatNumber(counts[maturity])}</b></span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <DetectionDataState request={summary} emptyTitle="Belum ada deteksi per blok" icon="leaf">
            Rekap muncul setelah hasil deteksi dari kamera yang terhubung ke blok kebun tersimpan.
          </DetectionDataState>
        </Card>
      )}
    </div>
  );
}
