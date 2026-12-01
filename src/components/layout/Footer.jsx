import React from "react";

export function Footer({ backendOnline }) {
  return (
    <footer>
      <span>
        © 2026 Kaora App ·{" "}
        {backendOnline ? "Backend PyTorch AI Ensemble Aktif" : "Mode Simulasi"}
      </span>
      <span>
        {backendOnline ? "Status: Backend Terhubung (127.0.0.1:8000)" : "Backend: Terputus"}
      </span>
    </footer>
  );
}
