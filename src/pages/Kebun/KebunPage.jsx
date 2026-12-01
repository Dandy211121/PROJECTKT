import React from "react";
import { C, BLOK, BLOCK_AREAS, CAMS, sum } from "../../data/index.js";
import { Card, PageHeader } from "../../components/ui/index.js";

export function Kebun() {
  return (
    <>
      <PageHeader
        t="Kebun dan Blok"
        s="Kelola blok, luas area, dan perangkat yang terpasang."
      >
        <button className="btn">Tambah Blok</button>
      </PageHeader>
      <div className="kpis k4">
        {Object.entries(BLOK).map(([k, v]) => (
          <Card key={k}>
            <h3>Blok {k}</h3>
            <p className="sub">
              Perkebunan Kakao · {BLOCK_AREAS[k]} ha
            </p>
            <div className="cmp one">
              <div>
                <small className="mut">Total buah</small>
                <b>{sum(v)}</b>
              </div>
              <div>
                <small className="mut">Siap panen</small>
                <b style={{ color: C.ok }}>{v.ok}</b>
              </div>
            </div>
            <small className="mut">
              {CAMS.filter((c) => c.b === k).length} kamera · 5 sensor
            </small>
          </Card>
        ))}
      </div>
    </>
  );
}
