import React from "react";
import { BLOK } from "../../data/index.js";
import { Badge, Card } from "../../components/ui/index.js";

const COMPARISON_ITEMS = [
  ["Paling banyak siap panen", "ok"],
  ["Paling banyak mentah", "raw"],
  ["Paling banyak terlalu matang", "over"],
  ["Paling banyak busuk / rusak", "bad"],
];

export function BlockComparisonCard() {
  const top = (c) => Object.entries(BLOK).sort((a, z) => z[1][c] - a[1][c])[0];

  return (
    <Card className="mb">
      <h3>Perbandingan Blok</h3>
      <div className="cmp">
        {COMPARISON_ITEMS.map(([l, c]) => (
          <div key={c}>
            <small className="mut">{l}</small>
            <b>Blok {top(c)[0]}</b>
            <Badge c={c}>{top(c)[1][c]} buah</Badge>
          </div>
        ))}
      </div>
    </Card>
  );
}
