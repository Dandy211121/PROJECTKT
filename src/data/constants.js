export const C = {
  bad: "#D9534F",
  ok: "#5EAD47",
  raw: "#E2B23F",
  over: "#ED8B43",
};

export const NM = {
  bad: "Busuk / Rusak",
  ok: "Matang Sempurna",
  raw: "Mentah",
  over: "Terlalu Matang",
};

export const ORDER = ["bad", "ok", "raw", "over"];

export const PERIODS = {
  "24 Jam": {
    n: 8,
    days: 1,
    lab: (i) => `${String(i * 3).padStart(2, "0")}:00`,
  },
  "7 Hari": {
    n: 7,
    days: 7,
    lab: (i) => ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"][i],
  },
  "30 Hari": {
    n: 10,
    days: 30,
    lab: (i) => `${i * 3 + 1} Okt`,
  },
  "6 Bulan": {
    n: 6,
    days: 180,
    lab: (i) => ["Mei", "Jun", "Jul", "Agu", "Sep", "Okt"][i],
  },
};

export const DEFAULT_CLOSEUP_BOXES = [
  [52, 100, "ok", 94],
  [84, 130, "raw", 88],
  [232, 90, "over", 81],
  [170, 120, "ok", 91],
];

export const DEFAULT_DASHBOARD_KPIS = {
  total: 1248,
  ok: 412,
  harv: 296,
  raw: 506,
  over: 187,
  bad: 143,
};

export const FALLBACK_DETECTION_RESULT = {
  total_detected_regions: 4,
  counts: { Mature: 2, Immature: 1, Overmature: 1 },
  detections: [
    {
      id: 1,
      prediction: "Mature",
      type: "ripe",
      confidence: 94.2,
      box_normalized: { left: "18%", top: "25%", width: "22%", height: "35%" },
    },
    {
      id: 2,
      prediction: "Immature",
      type: "unripe",
      confidence: 88.5,
      box_normalized: { left: "55%", top: "30%", width: "20%", height: "32%" },
    },
  ],
};
