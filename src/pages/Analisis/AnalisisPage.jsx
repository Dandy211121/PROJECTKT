import React, { useState } from "react";
import { BLOK, PERIODS, series, sum } from "../../data/index.js";
import { PageHeader, Select, Tabs, Card, Legend } from "../../components/ui/index.js";
import { DistChart } from "../../components/charts/index.js";
import { KpiGrid, TrendCard } from "../../components/common/index.js";
import { BlockComparisonCard } from "./BlockComparisonCard.jsx";
import { HarvestSummaryCard } from "./HarvestSummaryCard.jsx";

export function Analisis() {
  const [p, setP] = useState("7 Hari");
  const [b, setB] = useState("Semua");

  const bl = b === "Semua" ? BLOK : { [b]: BLOK[b] };
  const sh = b === "Semua" ? 1 : sum(BLOK[b]) / 1248;
  const s = series(p, sh);
  const t = (c) => s[c].reduce((a, v) => a + v, 0);
  const v = { ok: t("ok"), raw: t("raw"), over: t("over"), bad: t("bad") };
  v.total = v.ok + v.raw + v.over + v.bad;
  v.harv = Math.round(((296 * PERIODS[p].days) / 7) * sh);

  return (
    <>
      <PageHeader
        t="Analisis Panen"
        s="Pantau tren kematangan, distribusi buah, dan kesiapan panen dari seluruh blok kebun."
      >
        <Select
          v={b}
          on={setB}
          label="Blok"
          opts={[
            ["Semua", "Semua Blok"],
            ...Object.keys(BLOK).map((k) => [k, `Blok ${k}`]),
          ]}
        />
        <button className="btn ghost" onClick={() => {}}>
          Ekspor
        </button>
      </PageHeader>
      <div className="bar-f">
        <Tabs v={p} items={Object.keys(PERIODS)} on={setP} />
        <small className="mut">
          Perbandingan: periode sebelumnya dengan lama yang sama
        </small>
      </div>
      <KpiGrid v={v} />
      <div className="row r2">
        <TrendCard p={p} setP={setP} share={sh} title="Tren Kematangan Kakao" />
        <Card>
          <h3>Distribusi per Blok Area</h3>
          <p className="sub">Total dan rincian per kategori</p>
          <DistChart blocks={bl} />
          <Legend />
        </Card>
      </div>
      <BlockComparisonCard />
      <HarvestSummaryCard summary={v} />
    </>
  );
}
