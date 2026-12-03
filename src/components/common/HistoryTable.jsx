import React from "react";
import { C, NM } from "../../data/index.js";
import { Badge } from "../ui/index.js";
import { Pod } from "../illustrations/index.js";
import { formatNumber } from "../../lib/format.js";
import { MATURITY_CLASSES } from "./DetectionAnalytics.jsx";

function HistoryRows({ rows }) {
  return rows.map(([t, b, s, n, c], i) => (
    <tr key={i}>
      <td>
        <div className="th">
          <Pod c={C[c]} />
        </div>
      </td>
      <td>
        {t}
        <small className="mut">Riwayat</small>
      </td>
      <td>Blok {b}</td>
      <td>{s}</td>
      <td>
        <b>{n}</b>
      </td>
      <td>
        <Badge c={c}>{NM[c]}</Badge>
      </td>
    </tr>
  ));
}

export function HistoryTable({ rows }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th />
            <th>Waktu</th>
            <th>Blok</th>
            <th>Sumber</th>
            <th>Kandidat</th>
            <th>Dominan</th>
          </tr>
        </thead>
        <tbody>
          <HistoryRows rows={rows} />
        </tbody>
      </table>
    </div>
  );
}

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Makassar",
});
const SOURCES = { upload: "Unggah foto", snapshot: "Snapshot", cctv_stream: "CCTV" };

export function SavedDetectionTable({ sessions }) {
  return (
    <div className="scroll dashboard-history-scroll" tabIndex={0} aria-label="Tabel hasil deteksi tersimpan">
      <table>
        <thead>
          <tr><th>Waktu (WITA)</th><th>Blok</th><th>Sumber</th><th>Kandidat</th><th>Kematangan</th></tr>
        </thead>
        <tbody>
          {sessions.map((session) => (
            <tr key={session.id}>
              <td>{dateFormat.format(session.created_at * 1000)}</td>
              <td>{session.block_name || "Tanpa blok"}</td>
              <td>{session.camera_name || SOURCES[session.source_type] || session.source_type}
                {session.provenance === "legacy" && <small className="mut">Riwayat lama</small>}</td>
              <td><b>{formatNumber(session.total_detected_regions)}</b></td>
              <td>
                <div className="history-maturity">
                  {MATURITY_CLASSES.filter(([name]) => session[`${name.toLowerCase()}_count`] > 0)
                    .map(([name, key]) => (
                      <Badge key={key} c={key}>{NM[key]} · {session[`${name.toLowerCase()}_count`]}</Badge>
                    ))}
                  {!session.total_detected_regions && <small className="mut">Nol kandidat</small>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
