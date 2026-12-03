import React from "react";
import { fetchCameras } from "../../lib/api.js";
import { useDetectionData } from "../../hooks/useDetectionData.js";
import { DetectionDataState } from "../../components/common/DetectionDataState.jsx";
import { Badge, Card, PageHeader } from "../../components/ui/index.js";

export function Kamera({ go, backendStatus }) {
  const cameras = useDetectionData(fetchCameras, backendStatus?.online);
  return (
    <div className="phase3e-camera-page">
      <PageHeader t="Kamera & Pengambilan Gambar" s="Lihat perangkat terdaftar atau gunakan kamera perangkat untuk deteksi kakao." />
      <Card className="phase3e-camera-intro">
        <div>
          <h3>Kamera Perangkat</h3>
          <p className="sub">Ambil foto dengan kamera browser atau buka tayangan di halaman monitor.</p>
        </div>
        <div className="phase3e-actions">
          <button className="btn ghost" onClick={() => go("monitor")}>Buka Monitor</button>
          <button className="btn" onClick={() => go("deteksi")}>Buka Deteksi Kakao</button>
        </div>
      </Card>
      <Card className="phase3e-camera-inventory">
        <div className="hd">
          <div><h3>Inventaris Kamera</h3><p className="sub">Status berasal dari data inventaris.</p></div>
          <button className="btn ghost" disabled={cameras.loading} onClick={cameras.retry}>Sinkronisasi Kamera</button>
        </div>
        {cameras.data?.length ? (
          <div className="scroll">
            <table>
              <thead><tr><th>Kamera</th><th>Lokasi</th><th>Blok</th><th>Status Inventaris</th></tr></thead>
              <tbody>
                {cameras.data.map((camera) => {
                  const status = { online: ["ok", "Online"], ready: ["ok", "Siap"], warning: ["raw", "Perhatian"] };
                  const [color, label] = status[camera.status] ?? ["off", "Offline"];
                  return (
                    <tr key={camera.id}>
                      <td><b>{camera.name || camera.id}</b></td>
                      <td>{camera.location || "—"}</td>
                      <td>{camera.block_id ?? "—"}</td>
                      <td><Badge c={color}>{label}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <DetectionDataState request={cameras} emptyTitle="Belum ada kamera terdaftar" icon="cam">
            Kamera yang tersimpan di PROJECTKT akan muncul di inventaris.
          </DetectionDataState>
        )}
      </Card>
    </div>
  );
}
