import React from "react";
import { C, NM } from "../../data/index.js";
import { Badge } from "../ui/index.js";
import { Pod } from "../illustrations/index.js";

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
            <th>Buah</th>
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
