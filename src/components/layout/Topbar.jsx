import React from "react";
import { MAIN_NAV_ITEMS } from "../../config/navigation.js";
import { Icon } from "../ui/index.js";

export function Topbar({
  currentPage,
  menuOpen,
  onToggleMenu,
  onNavigate,
  backendStatus,
  onCheckBackend,
}) {
  const renderNavItem = ([k, label, icon]) => (
    <button
      key={k}
      className={`nl${currentPage === k ? " on" : ""}`}
      onClick={() => onNavigate(k)}
    >
      <Icon n={icon} s={17} />
      {label}
    </button>
  );

  return (
    <div className="top-wrap">
      <header className="topbar">
        <button className="brand" onClick={() => onNavigate("dashboard")}>
          <i>
            <Icon n="leaf" s={20} />
          </i>
          Kaora App
        </button>
        <nav className="links" aria-label="Navigasi utama">
          {MAIN_NAV_ITEMS.map(renderNavItem)}
        </nav>
        <div className="right">
          <button
            className={`backend-pill ${backendStatus.online ? "online" : "offline"}`}
            onClick={onCheckBackend}
            title={
              backendStatus.online
                ? backendStatus.aiReady
                  ? "Backend dan maturity model siap"
                  : "Backend terhubung; maturity model belum siap"
                : "Backend Offline - Klik untuk cek kembali"
            }
          >
            <span className="dot" />
            <span>
              {backendStatus.online
                ? backendStatus.aiReady
                  ? "Deteksi: Siap"
                  : "Maturity: Belum Siap"
                : "Backend: Offline"}
            </span>
          </button>
          <button className="ib burger" aria-label="Menu" onClick={onToggleMenu}>
            <Icon n="menu" />
          </button>
        </div>
      </header>
      {menuOpen && <div className="mob">{MAIN_NAV_ITEMS.map(renderNavItem)}</div>}
    </div>
  );
}
