import React from "react";

export function Badge({ c = "ok", children }) {
  return <span className={`badge b-${c}`}>{children}</span>;
}
