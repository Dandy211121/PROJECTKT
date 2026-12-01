import React from "react";

export function Tabs({ v, items, on }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((k) => (
        <button
          key={k}
          role="tab"
          className={k === v ? "on" : ""}
          onClick={() => on(k)}
        >
          {k}
        </button>
      ))}
    </div>
  );
}
