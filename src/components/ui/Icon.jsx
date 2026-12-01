import React from "react";

const ICON_PATHS = {
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  scan: "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M9 12h6",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  vid: "M3 6h13v12H3zM16 10l5-3v10l-5-3",
  leaf: "M12 21V9M12 9C12 5 8 3 4 3c0 4 2 7 8 6M12 13c0-4 4-6 8-6 0 4-2 7-8 6",
  cam: "M3 7h4l2-2h6l2 2h4v12H3zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  hist: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2",
  set: "M4 7h10M18 7h2M4 17h2M10 17h10",
  bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  check: "M5 12l4 4 10-10",
  up: "M12 16V4M7 9l5-5 5 5M4 20h16",
  menu: "M4 7h16M4 12h16M4 17h16",
  chev: "M6 9l6 6 6-6",
  warn: "M12 3 2 20h20zM12 10v4M12 17v.5",
  x: "M6 6l12 12M18 6 6 18",
  play: "M5 3l14 9-14 9V3z",
  pause: "M6 4h4v16H6zM14 4h4v16h-4z",
  refresh: "M23 4v6h-6M1 20v-6h6M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15",
};

export function Icon({ n, s = 18 }) {
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICON_PATHS[n]} />
    </svg>
  );
}
