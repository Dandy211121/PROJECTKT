import React from "react";
import { HIST } from "../../data/index.js";
import { Card, PageHeader } from "../../components/ui/index.js";
import { HistoryTable } from "../../components/common/index.js";

export function Riwayat() {
  return (
    <>
      <PageHeader
        t="Riwayat Deteksi"
        s="Semua hasil deteksi yang pernah disimpan. Ini data historis."
      />
      <Card>
        <HistoryTable rows={[...HIST, ...HIST]} />
      </Card>
    </>
  );
}
