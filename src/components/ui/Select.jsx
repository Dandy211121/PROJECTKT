import React from "react";

export function Select({ v, on, opts, label }) {
  return (
    <select
      className="sel"
      aria-label={label}
      value={v}
      onChange={(e) => on(e.target.value)}
    >
      {opts.map((o) => (
        <option key={o[0]} value={o[0]}>
          {o[1]}
        </option>
      ))}
    </select>
  );
}
