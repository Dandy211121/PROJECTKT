import React, { useState } from "react";
import { C, NM, ORDER } from "../../data/index.js";
import { smoothPath } from "./svgUtils.js";

export function TrendChart({ s, labels, categories = ORDER }) {
  const [h, setH] = useState(null);
  const n = labels.length;
  const W = 640;
  const H = 270;
  const L = 40;
  const B = 28;
  const T = 10;
  const R = 14;

  const tot = labels.map((_, i) => categories.reduce((a, c) => a + s[c][i], 0));
  const step = Math.max(1, Math.ceil(Math.max(0, ...tot) / 4));
  const mx = step * 4;
  const tickInterval = n <= 8 ? 1 : Math.ceil(n / 6);
  const x = (i) => n <= 1 ? (L + W - R) / 2 : L + ((W - L - R) * i) / (n - 1);
  const y = (v) => T + (H - T - B) * (1 - v / mx);

  const { paths: areas } = categories.reduce(
    (acc, c) => {
      const top = acc.base.map((b, i) => b + s[c][i]);
      const d =
        smoothPath(
          top.map((v, i) => [x(i), y(v)]),
          1
        ) +
        smoothPath(acc.base.map((v, i) => [x(i), y(v)]).reverse()) +
        "Z";
      acc.paths.push(
        <path
          key={c}
          d={d}
          fill={C[c]}
          fillOpacity=".85"
          stroke="#fff"
          strokeOpacity=".7"
        />
      );
      acc.base = top;
      return acc;
    },
    { base: Array(n).fill(0), paths: [] }
  );

  const move = (e) => {
    const r = e.currentTarget.ownerSVGElement.getBoundingClientRect();
    const px = (((e.touches ? e.touches[0].clientX : e.clientX) - r.left) / r.width) * W;
    setH(Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1)))));
  };

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Grafik tren kematangan kakao">
        {[0, 1, 2, 3, 4].map((t) => (
          <g key={t}>
            <line
              x1={L}
              x2={W - R}
              y1={y((mx * t) / 4)}
              y2={y((mx * t) / 4)}
              stroke="var(--bd)"
            />
            <text x={L - 6} y={y((mx * t) / 4) + 4} textAnchor="end">
              {Math.round((mx * t) / 4)}
            </text>
          </g>
        ))}
        {areas}
        {labels.map((l, i) => i % tickInterval === 0 && (
          <g key={i}>
            <line x1={x(i)} x2={x(i)} y1={H - B} y2={H - B + 4} stroke="var(--bd)" />
            <text x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}>
              {l}
            </text>
          </g>
        ))}
        {h !== null && (
          <line
            x1={x(h)}
            x2={x(h)}
            y1={T}
            y2={H - B}
            stroke="var(--tx)"
            strokeDasharray="3 3"
            opacity=".5"
          />
        )}
        <rect
          x={L}
          width={W - L - R}
          height={H}
          fill="transparent"
          onMouseMove={move}
          onTouchMove={move}
          onMouseLeave={() => setH(null)}
        />
      </svg>
      {h !== null && (
        <div
          className="tip"
          style={{ left: `min(calc(100% - 170px), ${(x(h) / W) * 100}%)`, top: 8 }}
        >
          <b>{labels[h]}</b>
          {[...categories].reverse().map((c) => (
            <div key={c}>
              <i style={{ background: C[c] }} />
              {NM[c]}: {s[c][h]}
            </div>
          ))}
          <b>Total: {tot[h]}</b>
        </div>
      )}
    </div>
  );
}
