import React, { useEffect, useRef } from "react";
import { Icon } from "../ui/index.js";
import KaoraLogo from "./KaoraLogo.jsx";

const MAIN_NAVIGATION = [
  ["dashboard", "Dashboard", "grid"],
  ["deteksi", "Deteksi Kakao", "scan"],
  ["analisis", "Analisis Deteksi", "chart"],
  ["monitor", "Monitor Perangkat", "vid"],
];

const MORE = [
  ["kebun", "Kebun dan Blok", "leaf"],
  ["kamera", "Kamera", "cam"],
  ["riwayat", "Riwayat Deteksi", "hist"],
  ["pengaturan", "Pengaturan", "set"],
];

export default function AppHeader({
  pg,
  go,
  menu,
  setMenu,
  more,
  setMore,
  bell,
  setBell,
  backendStatus,
}) {
  const isMore = MORE.some(([route]) => route === pg);
  const manageDropdownRef = useRef(null);
  const notificationsRef = useRef(null);

  useEffect(() => {
    if (!more && !bell) return undefined;
    const closeOutside = (event) => {
      if (!manageDropdownRef.current?.contains(event.target)) setMore(false);
      if (!notificationsRef.current?.contains(event.target)) setBell(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setMore(false);
        setBell(false);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [more, bell, setMore, setBell]);

  const Item = ([route, label, icon]) => (
    <button
      key={route}
      className={"nl" + (pg === route ? " on" : "")}
      aria-current={pg === route ? "page" : undefined}
      onClick={() => go(route)}
    >
      <Icon n={icon} s={17} />
      {label}
    </button>
  );

  return (
    <div className="top-wrap">
      <header className="topbar">
        <button className="brand" aria-label="KAORA - Dashboard" onClick={() => go("dashboard")}>
          <KaoraLogo size={36} />
        </button>

        <nav className="links" aria-label="Navigasi utama">
          {MAIN_NAVIGATION.map(Item)}
          <div className="dd" ref={manageDropdownRef}>
            <button
              className={"nl" + (isMore ? " on" : "")}
              aria-expanded={more}
              onClick={() => setMore(!more)}
            >
              Kelola
              <Icon n="chev" s={15} />
            </button>
            <div className={`menu manage-menu${more ? " is-open" : ""}`} aria-hidden={!more}>
              {MORE.map(Item)}
            </div>
          </div>
        </nav>

        <div className="right">
          <button
            className="sel kb"
            type="button"
            onClick={() => go("kebun")}
            aria-label="Informasi kebun"
          >
            Kebun · status aktual
          </button>

          <div className="dd" ref={notificationsRef}>
            <button className="ib" aria-label="Notifikasi" onClick={() => setBell(!bell)}>
              <Icon n="bell" />
              <b />
            </button>
            {bell && (
              <div className="menu r is-open">
                <div>
                  <b>Notifikasi operasional belum tersedia</b>
                  <small>Backend belum menyediakan sumber notifikasi perangkat atau panen.</small>
                </div>
              </div>
            )}
          </div>

          <button className="ib burger" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <Icon n="menu" />
          </button>
        </div>
      </header>
      {menu && <div className="mob">{[...MAIN_NAVIGATION, ...MORE].map(Item)}</div>}
    </div>
  );
}
