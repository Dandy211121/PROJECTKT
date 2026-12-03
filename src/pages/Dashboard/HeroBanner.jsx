import React from "react";
import { Icon } from "../../components/ui/index.js";

export function HeroBanner({ backendOnline, configuredTrees, matureCount, onOpenMonitor }) {
  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <section className="hero dashboard-hero">
      <img
        className="kaora-dashboard-hero-media"
        src="/images/hero.jpg"
        alt="Biji kakao"
      />
      <div className="shade" />
      <div className="top">
        <div>
          <span className="chip">
            {dateLabel}
          </span>
          <h2>Selamat Datang!!</h2>
          <p>
            Dari rimbunnya kebun hingga buah siap petik, temukan cerita kakao Anda dan nikmati setiap langkah menuju panen terbaik.
          </p>
        </div>
      </div>
      <div className="strip dashboard-strip">
        <div className="nm">
          <small>Kebun terpilih</small>
          <b>Kebun belum tersedia</b>
        </div>
        <div>
          <small>Pohon terkonfigurasi</small>
          <b>{configuredTrees ?? "Belum tersedia"}</b>
        </div>
        <div>
          <small>Kandidat matang</small>
          <b>{matureCount == null ? "Belum tersedia" : matureCount}</b>
        </div>
        <div>
          <small>Status video kamera</small>
          <b>Live feed tidak tersedia</b>
        </div>
        <button className="btn lime" onClick={onOpenMonitor}>
          <Icon n="vid" />
          Live Monitor
        </button>
      </div>
    </section>
  );
}
