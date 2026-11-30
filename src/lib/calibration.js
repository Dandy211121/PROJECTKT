import { useState, useEffect, useCallback } from "react";

export const DEFAULT_CROP_SIZE = 280;
export const DEFAULT_IOU_THRESHOLD = 0.25;
export const DEFAULT_CONF_THRESHOLD = 0.75;
export const LAST_CROP_STORAGE_KEY = "kaora_last_crop_size";

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function getCameraCropStorageKey(cameraId) {
  return `kaora_crop_size_${cameraId || "default"}`;
}

export function loadSavedCropSize(storageKey = LAST_CROP_STORAGE_KEY, fallback = DEFAULT_CROP_SIZE) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 80 && parsed <= 1600) {
      return Math.round(parsed);
    }
  } catch {
    // Ignore storage errors (private browsing, etc.)
  }
  return fallback;
}

export function saveCropSize(storageKey = LAST_CROP_STORAGE_KEY, cropSize) {
  try {
    const clamped = clamp(Math.round(cropSize), 80, 1600);
    window.localStorage.setItem(storageKey, String(clamped));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Menghitung area gambar aktual yang ter-render di dalam container object-fit: contain.
 */
export function computeRenderedImageRect(imgEl) {
  if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) {
    return null;
  }
  const boxW = imgEl.clientWidth;
  const boxH = imgEl.clientHeight;
  if (!boxW || !boxH) return null;

  const natRatio = imgEl.naturalWidth / imgEl.naturalHeight;
  const boxRatio = boxW / boxH;

  let renderedWidth;
  let renderedHeight;
  let offsetX;
  let offsetY;

  if (natRatio > boxRatio) {
    renderedWidth = boxW;
    renderedHeight = boxW / natRatio;
    offsetX = 0;
    offsetY = (boxH - renderedHeight) / 2;
  } else {
    renderedHeight = boxH;
    renderedWidth = boxH * natRatio;
    offsetX = (boxW - renderedWidth) / 2;
    offsetY = 0;
  }

  return {
    offsetX,
    offsetY,
    renderedWidth,
    renderedHeight,
    naturalWidth: imgEl.naturalWidth,
    naturalHeight: imgEl.naturalHeight,
    scaleRatio: imgEl.naturalWidth / renderedWidth,
  };
}

/**
 * Menghitung parameter crop_size dan stride (35% dari crop_size) yang valid untuk backend.
 */
export function computeCalibratedParams(guideBoxPx, scaleRatio) {
  const rawCrop = Math.round(guideBoxPx * (scaleRatio || 1));
  const calibratedCropSize = clamp(rawCrop, 80, 1600);
  const autoStride = clamp(Math.round(calibratedCropSize * 0.35), 25, 800);
  return { calibratedCropSize, autoStride };
}

/**
 * Hook untuk sinkronisasi ukuran gambar aktual, kotak kalibrasi, dan batas backend.
 */
export function useCropCalibration(imgRef, imgSrc, storageKey = LAST_CROP_STORAGE_KEY, active = true) {
  const [rect, setRect] = useState(null);
  const [box, setBox] = useState({ x: 0, y: 0, size: 120 });

  const getBounds = useCallback((r) => {
    if (!r) return { minGuidePx: 40, maxGuidePx: 200 };
    const maxDimPx = Math.max(24, Math.floor(Math.min(r.renderedWidth, r.renderedHeight)));
    const minByBackend = Math.ceil(80 / r.scaleRatio);
    const maxByBackend = Math.floor(1600 / r.scaleRatio);
    const minGuidePx = Math.min(maxDimPx, Math.max(24, minByBackend));
    const maxGuidePx = Math.max(minGuidePx, Math.min(maxDimPx, maxByBackend));
    return { minGuidePx, maxGuidePx };
  }, []);

  const syncRect = useCallback(
    (recenter = false) => {
      const nextRect = computeRenderedImageRect(imgRef.current);
      if (!nextRect) return;
      setRect(nextRect);

      const { minGuidePx, maxGuidePx } = getBounds(nextRect);
      setBox((prev) => {
        if (recenter) {
          const savedCrop = loadSavedCropSize(storageKey, DEFAULT_CROP_SIZE);
          const initialSize = clamp(Math.round(savedCrop / nextRect.scaleRatio), minGuidePx, maxGuidePx);
          return {
            size: initialSize,
            x: Math.round((nextRect.renderedWidth - initialSize) / 2),
            y: Math.round((nextRect.renderedHeight - initialSize) / 2),
          };
        }
        const nextSize = clamp(prev.size, minGuidePx, maxGuidePx);
        return {
          size: nextSize,
          x: clamp(prev.x, 0, Math.max(0, nextRect.renderedWidth - nextSize)),
          y: clamp(prev.y, 0, Math.max(0, nextRect.renderedHeight - nextSize)),
        };
      });
    },
    [imgRef, getBounds, storageKey]
  );

  useEffect(() => {
    if (!active || !imgSrc) {
      return;
    }
    const el = imgRef.current;
    if (!el) return;

    const handleLoad = () => syncRect(true);
    if (el.complete && el.naturalWidth > 0) {
      syncRect(true);
    } else {
      el.addEventListener("load", handleLoad);
    }

    let ro;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => syncRect(false));
      ro.observe(el);
    }
    const handleWinResize = () => syncRect(false);
    window.addEventListener("resize", handleWinResize);

    return () => {
      el.removeEventListener("load", handleLoad);
      ro?.disconnect();
      window.removeEventListener("resize", handleWinResize);
    };
  }, [active, imgSrc, imgRef, syncRect]);

  const { minGuidePx, maxGuidePx } = getBounds(rect);

  const setGuideBoxSize = useCallback(
    (nextRawSize) => {
      if (!rect) return;
      const nextSize = clamp(Math.round(nextRawSize), minGuidePx, maxGuidePx);
      setBox((prev) => {
        const cx = prev.x + prev.size / 2;
        const cy = prev.y + prev.size / 2;
        const nextX = clamp(Math.round(cx - nextSize / 2), 0, Math.max(0, rect.renderedWidth - nextSize));
        const nextY = clamp(Math.round(cy - nextSize / 2), 0, Math.max(0, rect.renderedHeight - nextSize));
        return { x: nextX, y: nextY, size: nextSize };
      });
    },
    [rect, minGuidePx, maxGuidePx]
  );

  const { calibratedCropSize, autoStride } = computeCalibratedParams(
    box.size,
    rect?.scaleRatio || 1
  );

  return {
    rect,
    box,
    setBox,
    minGuidePx,
    maxGuidePx,
    setGuideBoxSize,
    calibratedCropSize,
    autoStride,
    syncRect,
  };
}
