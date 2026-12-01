import React from "react";
import { Card } from "../../components/ui/index.js";
import { Closeup } from "../../components/illustrations/index.js";

export function ProcessingStage({ img, progress }) {
  return (
    <Card className="work center">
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
      <h3>Menganalisis Buah Kakao dengan PyTorch Ensemble…</h3>
      <div className="prog">
        <i style={{ width: `${progress}%` }} />
      </div>
      <p className="sub">
        {progress}% · Model: ResNet18 + EfficientNet-B0 (Multi-Scale Sliding Window &amp; NMS)
      </p>
    </Card>
  );
}
