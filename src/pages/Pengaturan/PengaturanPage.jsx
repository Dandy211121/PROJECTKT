import React, { useState } from "react";
import { Badge, Card, PageHeader } from "../../components/ui/index.js";

export function Pengaturan({ backendStatus, onCheckBackend }) {
  const [checking, setChecking] = useState(false);
  const model = backendStatus?.modelStatus;
  const status = checking || backendStatus?.checking;
  const refresh = async () => {
    setChecking(true);
    try {
      await onCheckBackend();
    } finally {
      setChecking(false);
    }
  };

  return (
    <>
      <PageHeader t="Pengaturan" s="Periksa kesiapan layanan dan model deteksi KAORA." />
      <div className="row r2 phase3e-settings-grid">
        <Card>
          <h3>Preferensi Tampilan</h3>
          <p className="sub">Tampilan mengikuti tema KAORA.</p>
        </Card>
        <Card>
          <h3>Akun & Profil</h3>
          <p className="sub">Layanan akun dan profil belum tersedia.</p>
        </Card>
        <Card>
          <h3>Status Backend dan Model</h3>
          {[
            ["API FastAPI", backendStatus?.online, "Terhubung", "Offline"],
            ["Database MySQL", model?.database?.status === "ready", "Terhubung", "Belum tersedia"],
            ["Model Kematangan", backendStatus?.aiReady, "Siap", "Belum siap"],
            ["Centroid OOD", model?.centroids_ready, "Siap", "Belum siap"],
          ].map(([name, ready, readyLabel, unavailableLabel]) => (
            <div className="phase3e-model-row" key={name}>
              <b>{name}</b>
              <Badge c={ready && !status ? "ok" : "off"}>{status ? "Memeriksa…" : ready ? readyLabel : unavailableLabel}</Badge>
            </div>
          ))}
          <button className="btn ghost" disabled={status} onClick={refresh}>Periksa Ulang</button>
        </Card>
        <Card>
          <h3>Informasi Aplikasi</h3>
          <div className="phase3e-model-row"><b>Nama</b><span>KAORA</span></div>
          <div className="phase3e-model-row"><b>Proyek</b><span>PROJECTKT</span></div>
        </Card>
      </div>
    </>
  );
}
