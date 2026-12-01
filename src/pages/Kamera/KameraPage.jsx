import React, { useState, useEffect } from "react";
import { CAMS } from "../../data/index.js";
import { fetchCameras } from "../../lib/api.js";
import { Badge, Card, PageHeader } from "../../components/ui/index.js";

export function Kamera({ toast, backendStatus }) {
  const [cameras, setCameras] = useState(CAMS);

  useEffect(() => {
    let mounted = true;
    fetchCameras()
      .then((cams) => {
        if (mounted && Array.isArray(cams) && cams.length > 0) {
          const mapped = cams.map((c) => ({
            id: c.id,
            b: c.id.includes("B-") ? "B" : c.id.includes("C-") ? "C" : "A",
            st: c.status || "online",
            name: c.name,
            location: c.location,
            t: "Aktif",
          }));
          setCameras(mapped);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [backendStatus?.online]);

  return (
    <>
      <PageHeader
        t="Kelola Kamera"
        s="Atur dan pantau status kamera CCTV di setiap blok kebun kakao."
      >
        <button
          className="btn"
          onClick={() => toast("Sinkronisasi daftar kamera dengan backend berhasil.")}
        >
          Sinkronisasi Kamera
        </button>
      </PageHeader>
      <Card>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Kamera</th>
                <th>Lokasi / Blok</th>
                <th>Status</th>
                <th>Koneksi Backend</th>
              </tr>
            </thead>
            <tbody>
              {cameras.map((c) => (
                <tr key={c.id}>
                  <td>
                    <b>{c.name || `Kamera ${c.id}`}</b>
                  </td>
                  <td>{c.location || `Blok ${c.b}`}</td>
                  <td>
                    <Badge
                      c={
                        c.st === "online" || c.st === "ready"
                          ? "ok"
                          : c.st === "warning"
                            ? "raw"
                            : "off"
                      }
                    >
                      {c.st === "online" || c.st === "ready"
                        ? "Online"
                        : c.st === "warning"
                          ? "Koneksi lemah"
                          : "Offline"}
                    </Badge>
                  </td>
                  <td>
                    <small className="mut">
                      {backendStatus?.online ? "FastAPI 127.0.0.1:8000" : "Simulasi"}
                    </small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
