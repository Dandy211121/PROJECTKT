import React, { useMemo } from "react";

export function Scene() {
  const els = useMemo(() => {
    let r = 7;
    const q = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    const o = [];
    const cl = ["#5EAD47", "#E2B23F", "#ED8B43", "#5EAD47", "#E2B23F"];

    [620, 800, 980, 1130].forEach((x, k) => {
      o.push(
        <path
          key={`t${k}`}
          d={`M${x - 8} 400Q${x} 300 ${x - 3} 190L${x + 7} 190Q${x + 10} 300 ${x + 10} 400Z`}
          fill="#4a3322"
        />
      );
      for (let i = 0; i < 9; i++) {
        const lx = x - 70 + q() * 150;
        const ly = 130 + q() * 110;
        o.push(
          <ellipse
            key={`l${k}${i}`}
            cx={lx}
            cy={ly}
            rx={34 + q() * 18}
            ry="12"
            fill={i % 2 ? "#2F7848" : "#1f5c37"}
            transform={`rotate(${-30 + q() * 60} ${lx} ${ly})`}
          />
        );
      }
      for (let i = 0; i < 5; i++) {
        const px = x - 18 + q() * 34;
        const py = 215 + q() * 85;
        o.push(
          <ellipse
            key={`p${k}${i}`}
            cx={px}
            cy={py}
            rx="9"
            ry="19"
            fill={cl[(i + k) % 5]}
            transform={`rotate(${-12 + q() * 24} ${px} ${py})`}
          />
        );
      }
    });
    return o;
  }, []);

  return (
    <svg
      className="scene"
      viewBox="0 0 1200 420"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bfe0cf" />
          <stop offset="1" stopColor="#f1f7de" />
        </linearGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#sk)" />
      <path d="M0 230Q200 160 380 220T760 190 1200 230V420H0Z" fill="#9cc9a0" />
      <path d="M0 280Q300 220 600 270T1200 260V420H0Z" fill="#6aa377" />
      <rect y="340" width="1200" height="80" fill="#3c2a1e" />
      {els}
    </svg>
  );
}
