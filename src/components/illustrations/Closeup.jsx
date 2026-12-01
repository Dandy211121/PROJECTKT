import React from "react";
import { C, NM, DEFAULT_CLOSEUP_BOXES } from "../../data/index.js";

export function Closeup({ boxes = DEFAULT_CLOSEUP_BOXES }) {
  return (
    <svg
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <rect width="320" height="200" fill="#6aa377" />
      <rect y="150" width="320" height="50" fill="#3c2a1e" />
      <path d="M60 200Q70 120 66 40M240 200Q250 120 244 30" stroke="#4a3322" strokeWidth="12" fill="none" />
      <ellipse cx="100" cy="60" rx="60" ry="16" fill="#1f5c37" />
      <ellipse cx="220" cy="50" rx="70" ry="16" fill="#2F7848" />
      {boxes.map(([x, y, c, p], i) => {
        const t = `${NM[c].split(" ")[0]} ${p}%`;
        return (
          <g key={i}>
            <ellipse cx={x} cy={y} rx="9" ry="19" fill={C[c]} />
            <rect
              x={x - 24}
              y={y - 30}
              width="48"
              height="52"
              rx="4"
              fill="none"
              stroke={C[c]}
              strokeWidth="2"
            />
            <rect x={x - 24} y={y - 42} width={t.length * 5 + 6} height="12" rx="3" fill={C[c]} />
            <text x={x - 21} y={y - 33} fontSize="8" fill="#fff" fontWeight="700">
              {t}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
