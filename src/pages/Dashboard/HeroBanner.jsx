import React from "react";
import { C } from "../../data/index.js";
import { Icon } from "../../components/ui/index.js";
import { Scene } from "../../components/illustrations/index.js";

export function HeroBanner({ backendOnline, matureCount, onOpenMonitor }) {
  return (
    <section className="hero">
      <Scene />
      <div className="shade" />
      <div className="top">
        <div>
          <span className="chip">
            Minggu, 18 Oktober 2026 ·{" "}
            {backendOnline ? "Live AI Backend Active" : "7 hari terakhir"}
          </span>
          <h2>Selamat Datang, Pak Hendra</h2>
          <p>
            Pantau kondisi kebun dan temukan buah kakao yang siap dipanen hari
            ini.
          </p>
        </div>
      </div>
      <div className="strip">
        <div className="nm">
          <small>Blok dengan panen terbanyak</small>
          <b>Blok A</b>
        </div>
        <div>
          <small>Luas</small>
          <b>2,4 ha</b>
        </div>
        <div>
          <small>Siap panen</small>
          <b style={{ color: C.ok }}>{matureCount}</b>
        </div>
        <div>
          <small>Backend AI</small>
          <b style={{ color: backendOnline ? C.ok : C.bad }}>
            {backendOnline ? "Online" : "Offline"}
          </b>
        </div>
        <button className="btn lime" onClick={onOpenMonitor}>
          <Icon n="vid" />
          Live Monitor
        </button>
      </div>
    </section>
  );
}
