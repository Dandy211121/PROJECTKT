import React from "react";
import { Card, PageHeader } from "../../components/ui/index.js";

const PROFILE_FIELDS = [
  ["Nama Lengkap", "Hendra Saputra"],
  ["Email", "hendra@contoh.id"],
  ["Kebun Default", "Perkebunan Utama"],
];

export function Pengaturan({ toast }) {
  return (
    <>
      <PageHeader
        t="Pengaturan Akun"
        s="Kelola profil, kebun default, dan keamanan."
      />
      <Card className="form">
        {PROFILE_FIELDS.map(([l, v]) => (
          <label key={l}>
            {l}
            <input defaultValue={v} />
          </label>
        ))}
        <button className="btn" onClick={() => toast("Perubahan disimpan.")}>
          Simpan Perubahan
        </button>
      </Card>
    </>
  );
}
