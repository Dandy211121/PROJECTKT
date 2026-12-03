import React from "react";

export function Footer({ backendOnline, aiReady }) {
  return (
    <footer>
      <span>
        © 2026 Kaora App ·{" "}
        {backendOnline
          ? aiReady
            ? "Deteksi AI siap"
            : "Backend Terhubung - Model AI Belum Siap"
          : "Backend Terputus"}
      </span>
      <span>
        {backendOnline
          ? aiReady
            ? "Status: AI Ensemble Siap"
            : "Status: Backend Terhubung, Inference Tidak Siap"
          : "Backend: Terputus"}
      </span>
    </footer>
  );
}
