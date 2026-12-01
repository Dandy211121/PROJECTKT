import React from "react";
import { C, NM, BLOK, sum } from "../../data/index.js";

export function DistChart({ blocks = BLOK }) {
  const mx = Math.max(...Object.values(blocks).map(sum));
  return (
    <div>
      {Object.entries(blocks).map(([k, v]) => (
        <div className="bar" key={k}>
          <span>Blok {k}</span>
          <div className="tr">
            {["ok", "raw", "over", "bad"].map((c) => (
              <i
                key={c}
                tabIndex="0"
                style={{ width: `${(v[c] / mx) * 100}%`, background: C[c] }}
                title={`Blok ${k} — ${NM[c]}: ${v[c]} buah`}
                aria-label={`Blok ${k} ${NM[c]} ${v[c]} buah`}
              />
            ))}
          </div>
          <em>{sum(v)}</em>
        </div>
      ))}
      <p className="sub">Arahkan kursor ke segmen untuk melihat jumlah per kategori.</p>
    </div>
  );
}
