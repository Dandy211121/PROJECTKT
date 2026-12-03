import React, { useState } from "react";
import { Card, Icon, PageHeader, Select } from "../../components/ui/index.js";
import { DetectionDataState } from "../../components/common/DetectionDataState.jsx";
import { MATURITY_CLASSES } from "../../components/common/DetectionAnalytics.jsx";
import { SavedDetectionTable } from "../../components/common/HistoryTable.jsx";
import { useDetectionData } from "../../hooks/useDetectionData.js";
import { fetchAnalyticsHistory } from "../../lib/api.js";
import { NM } from "../../data/index.js";

const loadHistory = (signal) => fetchAnalyticsHistory(100, signal);

export function Riwayat({ backendStatus }) {
  const history = useDetectionData(loadHistory, backendStatus?.online);
  const [maturity, setMaturity] = useState("");
  const sessions = history.data ?? [];
  const filtered = maturity ? sessions.filter((session) => session[`${maturity.toLowerCase()}_count`] > 0) : sessions;
  return (
    <div className="riwayat-page">
      <PageHeader
        t="Riwayat Deteksi"
        s="Tinjau hingga 100 sesi terbaru, termasuk riwayat lama. Filter kematangan berlaku pada daftar ini."
      />
      {history.data && (
        <Card className="history-overview">
          <div className="history-overview-summary">
            <Icon n="hist" s={24} />
            <div className="history-overview-labels">
              <b className="history-overview-total">{sessions.length}</b>
              <span>Sesi terbaru</span>
            </div>
          </div>
        </Card>
      )}
      <section className="history-records">
        <div className="history-list-heading">
          <h2>Sesi dan Riwayat Lama</h2>
          <label className="analysis-period-control">
            <span>Kematangan</span>
            <Select
              v={maturity}
              on={setMaturity}
              label="Kematangan"
              opts={[
                ["", "Semua kelas"],
                ...MATURITY_CLASSES.map(([name, key]) => [name, NM[key]]),
              ]}
            />
          </label>
        </div>
        {sessions.length ? (
          <>
            <p className="history-filter-note">Menampilkan {filtered.length} dari {sessions.length} sesi terbaru.</p>
            {filtered.length ? <SavedDetectionTable sessions={filtered} /> : (
              <p className="history-no-match">Belum ada sesi yang memuat kategori ini.</p>
            )}
          </>
        ) : (
          <DetectionDataState request={history} emptyTitle="Belum ada riwayat deteksi">
            Hasil deteksi yang berhasil disimpan akan muncul di sini.
          </DetectionDataState>
        )}
      </section>
    </div>
  );
}
