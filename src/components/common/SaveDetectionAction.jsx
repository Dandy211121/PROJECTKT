import React, { useRef, useState } from "react";
import { saveDetectionResult } from "../../lib/api.js";

export function SaveDetectionAction({ result, label = "Simpan Hasil Deteksi" }) {
  const active = useRef(false);
  const [saving, setSaving] = useState(false);
  const [session, setSession] = useState(null);
  const [error, setError] = useState(null);
  const eligible = result?.save_eligible && result.result_id
    && (result.persistence_available || result.persistence_enabled);
  const save = async () => {
    if (!eligible || session !== null || active.current) return;
    active.current = true;
    setSaving(true);
    setError(null);
    try {
      const { session_id } = await saveDetectionResult(result.result_id);
      setSession(session_id);
    } catch (cause) {
      setError({ message: cause.message, expired: cause.code === "UNKNOWN_RESULT" });
    } finally {
      setSaving(false);
      active.current = false;
    }
  };
  return (
    <>
      <button type="button" className="btn" disabled={!eligible || saving || session !== null || error?.expired} onClick={save}>
        {saving ? "Menyimpan…" : label}
      </button>
      {session !== null && <small role="status">Hasil tersimpan pada sesi #{session}.</small>}
      {error && <small role="alert">{error.message}</small>}
    </>
  );
}
