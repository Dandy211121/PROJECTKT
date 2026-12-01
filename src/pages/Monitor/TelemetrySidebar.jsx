import React from "react";
import { C } from "../../data/index.js";
import { Icon, Badge, Card } from "../../components/ui/index.js";

export function TelemetrySidebar({
  stats,
  selectedCameraId,
  camCropSize,
  camStride,
  camIou,
  camConf,
  camMinLogit,
  camMinSimilarity,
}) {
  return (
    <div>
      <Card className="mb">
        <div className="hd">
          <div>
            <h3>Telemetri Real-Time</h3>
            <p className="sub">Hasil deteksi ensemble PyTorch pada frame video aktif</p>
          </div>
          <Badge c={stats.total > 0 ? "ok" : "off"}>
            {stats.total > 0 ? `${stats.total} Buah` : "Memindai…"}
          </Badge>
        </div>

        <div className="sen">
          <div className="n">
            <Badge c="ok">Siap Panen (Matang)</Badge>
            <small>Kematangan optimal untuk dipanen</small>
          </div>
          <b className="val" style={{ color: C.ok }}>
            {stats.mature}
          </b>
        </div>

        <div className="sen">
          <div className="n">
            <Badge c="raw">Mentah</Badge>
            <small>Masih hijau / belum siap</small>
          </div>
          <b className="val" style={{ color: C.raw }}>
            {stats.immature}
          </b>
        </div>

        <div className="sen">
          <div className="n">
            <Badge c="over">Terlalu Matang</Badge>
            <small>Perlu segera dipetik</small>
          </div>
          <b className="val" style={{ color: C.over }}>
            {stats.overmature}
          </b>
        </div>
      </Card>

      <Card>
        <h3>Petunjuk Pengambilan Gambar</h3>
        <p className="sub">Optimalkan akurasi deteksi AI model kebun</p>
        <div className="note ok">
          <Icon n="check" />
          <div>
            <b>Pencahayaan Cukup</b>
            <small>
              Arahkan kamera ke buah dengan sinar matahari terang atau lampu yang cukup.
            </small>
          </div>
        </div>
        <div className="note">
          <Icon n="scan" />
          <div>
            <b>Kalibrasi Kamera ({selectedCameraId})</b>
            <small>
              Crop aktif: {camCropSize} px · Auto-Stride: {camStride} px · IoU:{" "}
              {camIou.toFixed(2)} · Conf: {camConf.toFixed(2)} · Logit:{" "}
              {(camMinLogit ?? 2.5).toFixed(1)} · Sim:{" "}
              {(camMinSimilarity ?? 0.65).toFixed(2)}
            </small>
          </div>
        </div>
      </Card>
    </div>
  );
}
