import React from "react";
import { HARVEST_LOGS } from "../../data/index.js";
import { formatNumber } from "../../lib/format.js";
import { Card } from "../../components/ui/index.js";

export function HarvestSummaryCard({ summary }) {
  return (
    <Card>
      <h3>Ringkasan Panen</h3>
      <p className="sub">Prediksi dari deteksi dan catatan panen dipisahkan.</p>
      <div className="cmp">
        <div>
          <small className="mut">Diprediksi siap panen</small>
          <b>{formatNumber(summary.ok)}</b>
        </div>
        <div>
          <small className="mut">Tercatat dipanen</small>
          <b>{formatNumber(summary.harv)}</b>
        </div>
        <div>
          <small className="mut">Masih mentah</small>
          <b>{formatNumber(summary.raw)}</b>
        </div>
        <div>
          <small className="mut">Terlalu matang / rusak</small>
          <b>{formatNumber(summary.over + summary.bad)}</b>
        </div>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Blok</th>
              <th>Dipanen</th>
              <th>Catatan</th>
            </tr>
          </thead>
          <tbody>
            {HARVEST_LOGS.map((r) => (
              <tr key={r[0]}>
                <td>{r[0]}</td>
                <td>Blok {r[1]}</td>
                <td>
                  <b>{r[2]}</b> buah
                </td>
                <td>{r[3]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
