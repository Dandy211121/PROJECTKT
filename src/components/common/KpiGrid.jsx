import React from "react";
import { Card } from "../ui/index.js";
import { formatNumber } from "../../lib/format.js";

export function KpiGrid({ items }) {
  return (
    <div className="kpis k4">
      {items.map(([label, value, icon]) => (
        <Card key={label} className="kpi">
          <div className="t">
            <span className="ic">
              <img src={`/images/kpi/${icon}.webp`} alt="" />
            </span>
            {label}
          </div>
          <b>{formatNumber(value)}</b>
        </Card>
      ))}
    </div>
  );
}
