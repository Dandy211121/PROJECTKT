import React from "react";
import { PERIODS, series } from "../../data/index.js";
import { Card, Tabs, Legend, DemoTag } from "../ui/index.js";
import { TrendChart } from "../charts/index.js";

export function TrendCard({ p, setP, share = 1, title = "Tren Kematangan Kakao" }) {
  return (
    <Card>
      <div className="hd">
        <div>
          <h3>{title}</h3>
          <p className="sub">
            Jumlah buah terdeteksi per kategori kematangan <DemoTag />
          </p>
        </div>
        <Tabs v={p} items={Object.keys(PERIODS)} on={setP} />
      </div>
      <TrendChart
        s={series(p, share)}
        labels={Array.from({ length: PERIODS[p].n }, (_, i) => PERIODS[p].lab(i))}
      />
      <Legend />
    </Card>
  );
}
