import React from "react";
import { Icon } from "../ui/index.js";
import KaoraLogo from "./KaoraLogo.jsx";

const MAIN_NAVIGATION = [
  ["dashboard", "Dashboard"],
  ["deteksi", "Deteksi Kakao"],
  ["analisis", "Analisis Deteksi"],
  ["monitor", "Monitor Perangkat"],
];

export default function AppFooter({ go }) {
  return (
    <footer className="site-footer">
      <div className="footer-shell">
        <div className="footer-brand-block">
          <div className="footer-brand">
            <span className="footer-brand-mark">
              <KaoraLogo symbolOnly size={34} />
            </span>
            <div>
              <h3>KAORA</h3>
              <small>Agriculture Intelligence</small>
            </div>
          </div>
          <p>Solusi teknologi untuk mendukung petani kakao dalam meningkatkan produktivitas dan kualitas hasil panen.</p>
          <div className="footer-socials">
            {[
              ["Facebook", "/facebook.png", "https://www.facebook.com/"],
              ["Instagram", "/instagram.png", "https://www.instagram.com/"],
              ["LinkedIn", "/linkedin.png", "https://www.linkedin.com/"],
              ["X", "/twitter.png", "https://x.com/"],
            ].map(([name, src, href]) => (
              <a
                className={`footer-social-link${name === "Instagram" ? " footer-social-link--instagram" : ""}`}
                key={name}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Kunjungi ${name}`}
              >
                <span className="footer-social-fallback" aria-hidden="true">
                  {name === "Facebook" ? "f" : name === "Instagram" ? "ig" : name === "LinkedIn" ? "in" : "x"}
                </span>
                <img
                  className="footer-social-icon"
                  src={src}
                  alt=""
                  width="28"
                  height="28"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              </a>
            ))}
          </div>
        </div>

        <div className="footer-links-wrap">
          <div className="footer-links">
            <h4>Navigasi</h4>
            <ul>
              {MAIN_NAVIGATION.map(([route, label]) => (
                <li key={route}>
                  <button className="footer-nav-link" type="button" onClick={() => go?.(route)}>
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="footer-links">
            <h4>Kelola</h4>
            <ul>
              {[
                ["kebun", "Kebun dan Blok"],
                ["kamera", "Kamera"],
                ["riwayat", "Riwayat Deteksi"],
                ["pengaturan", "Pengaturan"],
              ].map(([route, label]) => (
                <li key={route}><button className="footer-nav-link" type="button" onClick={() => go(route)}>{label}</button></li>
              ))}
            </ul>
          </div>
        </div>

        <div className="footer-cta">
          <h4>Mulai analisis kematangan kakao</h4>
          <p>Verifikasi gambar kakao dan tinjau hasil klasifikasi yang tersimpan.</p>
          <button className="btn footer-btn" type="button" onClick={() => go?.("deteksi")}>
            Mulai Deteksi Kakao
            <Icon n="chev" s={15} />
          </button>
        </div>
      </div>
    </footer>
  );
}
