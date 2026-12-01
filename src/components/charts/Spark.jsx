import React from "react";
import { smoothPath } from "./svgUtils.js";

export function Spark({ p, c }) {
  return (
    <svg width="84" height="26" viewBox="0 0 84 26">
      <path
        d={smoothPath(
          p.map((v, i) => [i * 14, 24 - v * 22]),
          1
        )}
        fill="none"
        stroke={c}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
