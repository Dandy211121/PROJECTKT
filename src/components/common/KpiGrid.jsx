import React from "react";
import { Icon, Card } from "../ui/index.js";
import { formatNumber } from "../../lib/format.js";

export function KpiGrid({ v }) {
  const items = [
    ["Total Buah Terdeteksi", v.total, "scan", "#2F7848"],
    ["Siap Panen", v.ok, "check", "#5EAD47"],
    ["Sudah Dipanen", v.harv, "leaf", "#174D35"],
    ["Mentah", v.raw, "chart", "#E2B23F"],
    ["Terlalu Matang", v.over, "hist", "#ED8B43"],
    ["Busuk / Rusak", v.bad, "x", "#D9534F"],
  ];

  return (
    <div className="kpis">
      {items.map(([l, n, i, c]) => (
        <Card key={l} className="kpi">
          <div className="t">
            <span className="ic" style={{ background: c }}>
              <Icon n={i} s={15} />
            </span>
            {l}
          </div>
          <b>{formatNumber(n)}</b>
        </Card>
      ))}
    </div>
  );
}
