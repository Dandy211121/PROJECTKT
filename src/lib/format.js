export const formatNumber = (n) => n.toLocaleString("id-ID");

export const fmt = formatNumber;

export function formatPredictionLabel(prediction) {
  if (prediction === "Mature") return "Matang";
  if (prediction === "Immature") return "Mentah";
  return "Terlalu Matang";
}
