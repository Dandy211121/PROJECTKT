import React from "react";
import { C, NM, ORDER } from "../../data/index.js";

export function Legend() {
  return (
    <div className="leg">
      {[...ORDER].reverse().map((c) => (
        <span key={c}>
          <i style={{ background: C[c] }} />
          {NM[c]}
        </span>
      ))}
    </div>
  );
}
