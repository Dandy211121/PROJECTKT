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
