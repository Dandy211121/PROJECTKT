import React, { useState } from "react";
import {
  Dashboard,
  Deteksi,
  Analisis,
  Monitor,
  Kebun,
  Kamera,
  Riwayat,
  Pengaturan,
} from "./pages/index.js";
import { useHashRoute } from "./hooks/useHashRoute.js";
import { useBackendHealth } from "./hooks/useBackendHealth.js";
import { useToast } from "./hooks/useToast.js";
import AppHeader from "./components/layout/AppHeader.jsx";
import AppFooter from "./components/layout/AppFooter.jsx";
import { Toast } from "./components/layout/Toast.jsx";

const PAGES = {
  dashboard: Dashboard,
  deteksi: Deteksi,
  analisis: Analisis,
  monitor: Monitor,
  kebun: Kebun,
  kamera: Kamera,
  riwayat: Riwayat,
  pengaturan: Pengaturan,
};

export default function App() {
  const { page, navigate } = useHashRoute();
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const { backendStatus, verifyBackend } = useBackendHealth();
  const { message, toast } = useToast();

  const go = (targetPage) => {
    navigate(targetPage);
    setMenuOpen(false);
    setMoreOpen(false);
    setBellOpen(false);
  };

  const handleCheckBackend = () => {
    verifyBackend();
    toast(
      backendStatus.online
        ? backendStatus.aiReady
          ? "Backend dan maturity model tersambung."
          : "Backend tersambung, tetapi maturity model belum siap."
        : "Mencoba menghubungkan ulang ke backend..."
    );
  };

  const Page = PAGES[page] || Dashboard;

  return (
    <div className="shell">
      <AppHeader
        pg={page}
        go={go}
        menu={menuOpen}
        setMenu={setMenuOpen}
        more={moreOpen}
        setMore={setMoreOpen}
        bell={bellOpen}
        setBell={setBellOpen}
        backendStatus={backendStatus}
        onCheckBackend={handleCheckBackend}
      />
      <main className="app-main" key={page} data-page={page}>
        <Page go={go} toast={toast} backendStatus={backendStatus} onCheckBackend={verifyBackend} />
      </main>
      <AppFooter go={go} />
      <Toast message={message} />
    </div>
  );
}
