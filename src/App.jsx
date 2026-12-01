import React, { useState } from "react";
import { Dashboard, Deteksi, Analisis, Monitor } from "./pages/index.js";
import { useHashRoute } from "./hooks/useHashRoute.js";
import { useBackendHealth } from "./hooks/useBackendHealth.js";
import { useToast } from "./hooks/useToast.js";
import { Topbar } from "./components/layout/Topbar.jsx";
import { Footer } from "./components/layout/Footer.jsx";
import { Toast } from "./components/layout/Toast.jsx";

const PAGES = {
  dashboard: Dashboard,
  deteksi: Deteksi,
  analisis: Analisis,
  monitor: Monitor,
};

export default function App() {
  const { page, navigate } = useHashRoute();
  const [menuOpen, setMenuOpen] = useState(false);
  const { backendStatus, verifyBackend } = useBackendHealth();
  const { message, toast } = useToast();

  const go = (targetPage) => {
    navigate(targetPage);
    setMenuOpen(false);
  };

  const handleCheckBackend = () => {
    verifyBackend();
    toast(
      backendStatus.online
        ? "Backend AI Aktif & Tersambung (FastAPI 127.0.0.1:8000)"
        : "Mencoba menghubungkan ulang ke backend..."
    );
  };

  const Page = PAGES[page] || Dashboard;

  return (
    <div className="shell">
      <Topbar
        currentPage={page}
        menuOpen={menuOpen}
        onToggleMenu={() => setMenuOpen((prev) => !prev)}
        onNavigate={go}
        backendStatus={backendStatus}
        onCheckBackend={handleCheckBackend}
      />
      <main key={page}>
        <Page go={go} toast={toast} backendStatus={backendStatus} />
        <Footer backendOnline={backendStatus.online} />
      </main>
      <Toast message={message} />
    </div>
  );
}
