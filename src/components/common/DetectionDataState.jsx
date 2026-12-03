import React from "react";
import { Icon } from "../ui/index.js";

export function DetectionDataState({ request, emptyTitle, children, icon = "hist" }) {
  if (request.loading) {
    return (
      <div className="loading-state" role="status">
        <div className="spinner" aria-hidden="true" />
        <p>Memuat data deteksi…</p>
      </div>
    );
  }
  if (request.error) {
    return (
      <div className="error-state" role="alert">
        <Icon n="warn" s={24} />
        <h4>Gagal memuat data deteksi</h4>
        <p>{request.error}</p>
        <button className="btn ghost" type="button" onClick={request.retry}>Coba Lagi</button>
      </div>
    );
  }
  return (
    <div className="empty-state">
      <Icon n={icon} s={24} />
      <h4>{emptyTitle}</h4>
      <p>{children}</p>
    </div>
  );
}
