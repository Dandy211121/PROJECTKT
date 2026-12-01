export function smoothPath(pts, first) {
  return pts
    .map(([x, y], i) =>
      i
        ? `C${(pts[i - 1][0] + x) / 2},${pts[i - 1][1]} ${(pts[i - 1][0] + x) / 2},${y} ${x},${y}`
        : `${first ? "M" : "L"}${x},${y}`
    )
    .join("");
}
