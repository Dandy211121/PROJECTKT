import React from "react";
import { Card } from "../../components/ui/index.js";
import { Closeup } from "../../components/illustrations/index.js";

export function ProcessingStage({ img }) {
  return (
    <Card className="deteksi-panel deteksi-state-wrap">
      <div className="cam big" style={{ position: "relative" }}>
        {img ? (
          <img
            src={img}
            alt="Memproses"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              filter: "brightness(0.7)",
            }}
          />
        ) : (
          <Closeup boxes={[]} />
        )}
      </div>
      <h3>Memindai Foto Kakao</h3>
      <div className="prog prog-indeterminate" role="progressbar" aria-label="Sedang menjalankan analisis">
        <i />
      </div>
      <p className="sub">
        Model sedang menganalisis gambar.
      </p>
    </Card>
  );
}
