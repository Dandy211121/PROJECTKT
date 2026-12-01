import React from "react";

export function Pod({ c, s = 30 }) {
  return (
    <svg width={s} height={s} viewBox="0 0 30 30">
      <ellipse cx="15" cy="16" rx="6" ry="11" fill={c} transform="rotate(25 15 16)" />
      <path d="M12 8q4 8 0 17M16 6q4 9 1 19" stroke="#0003" fill="none" />
    </svg>
  );
}
