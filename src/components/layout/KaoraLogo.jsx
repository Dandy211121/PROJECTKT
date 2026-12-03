import React from "react";

export default function KaoraLogo({ symbolOnly = false, size = 36, className = "" }) {
  return (
    <svg
      className={`kaora-logo ${className}`.trim()}
      width={symbolOnly ? size : size * 4}
      height={size}
      viewBox={symbolOnly ? "0 0 40 40" : "0 0 160 40"}
      role="img"
      aria-label={symbolOnly ? "Simbol KAORA" : "KAORA"}
    >
      <g transform="translate(2 2)">
        <path
          d="M18 35C8 31 5 23 8 14c2-5 6-9 11-12 5 4 9 9 10 15 1 8-3 15-11 18Z"
          fill="#6B4534"
        />
        <path
          d="M18 34c-1-8-1-15 5-22M15 22c-3-2-5-3-8-3"
          fill="none"
          stroke="#F5F0E6"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path d="M17 7C13 2 7 3 4 5c2 5 7 7 13 5" fill="#315B43" />
        <path
          d="M16 10C12 7 9 6 5 6"
          fill="none"
          stroke="#FCFAF5"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>
      {!symbolOnly && (
        <text
          x="47"
          y="27"
          fill="#203D31"
          fontFamily="inherit"
          fontSize="21"
          fontWeight="800"
          letterSpacing="1.4"
        >
          KAORA
        </text>
      )}
    </svg>
  );
}
