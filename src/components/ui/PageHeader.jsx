import React from "react";

export function PageHeader({ t, s, children }) {
  return (
    <div className="phead">
      <div>
        <h1>{t}</h1>
        <p>{s}</p>
      </div>
      <div className="acts">{children}</div>
    </div>
  );
}
