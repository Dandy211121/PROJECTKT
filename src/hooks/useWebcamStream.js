import { useState, useEffect, useCallback } from "react";

/**
 * Mengelola stream kamera perangkat (getUserMedia), izin akses, dan pengaitan ke elemen <video>.
 */
export function useWebcamStream({
  enabled,
  facingMode,
  idealFacing = false,
  width = 1280,
  height = 720,
}) {
  const [stream, setStream] = useState(null);
  const [hasPermission, setHasPermission] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    let activeStream = null;
    let isCancelled = false;

    if (!enabled) {
      return undefined;
    }

    const facingConstraint = idealFacing ? { ideal: facingMode } : facingMode;

    navigator.mediaDevices
      ?.getUserMedia?.({
        video: {
          facingMode: facingConstraint,
          width: { ideal: width },
          height: { ideal: height },
        },
        audio: false,
      })
      .then((mediaStream) => {
        if (isCancelled) {
          mediaStream.getTracks().forEach((track) => track.stop());
          return;
        }
        activeStream = mediaStream;
        setStream(mediaStream);
        setHasPermission(true);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (isCancelled) return;
        console.warn("Kamera tidak dapat diakses:", err);
        setStream(null);
        setHasPermission(false);
        setErrorMsg(err.message || "Izin akses kamera belum diberikan.");
      });

    return () => {
      isCancelled = true;
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
      }
      setStream(null);
    };
  }, [enabled, facingMode, idealFacing, width, height]);

  const attachVideo = useCallback(
    (videoEl) => {
      if (videoEl && videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }
    },
    [stream]
  );

  const isActive = Boolean(enabled && stream);

  return {
    stream,
    isActive,
    hasPermission,
    errorMsg,
    attachVideo,
  };
}
