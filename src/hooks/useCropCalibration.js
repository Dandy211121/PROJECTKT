import { useState, useEffect, useCallback, useRef } from "react";
import {
  DEFAULT_CROP_SIZE,
  LAST_CROP_STORAGE_KEY,
  clamp,
  loadSavedCropSize,
  computeRenderedImageRect,
  computeCalibratedParams,
} from "../lib/calibration.js";

/**
 * Hook untuk sinkronisasi ukuran gambar aktual, kotak kalibrasi, dan batas backend.
 */
export function useCropCalibration(
  imgRef,
  imgSrc,
  storageKey = LAST_CROP_STORAGE_KEY,
  active = true
) {
  const [rect, setRect] = useState(null);
  const [box, setBox] = useState({ x: 0, y: 0, size: 120 });
  const initializedRef = useRef(false);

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
    (forceRecenter = false) => {
      const nextRect = computeRenderedImageRect(imgRef.current);
      if (!nextRect) return;
      setRect(nextRect);

      const shouldCenter = forceRecenter || !initializedRef.current;
      initializedRef.current = true;

      const { minGuidePx, maxGuidePx } = getBounds(nextRect);
      setBox((prev) => {
        if (shouldCenter) {
          const savedCrop = loadSavedCropSize(storageKey, DEFAULT_CROP_SIZE);
          const initialSize = clamp(
            Math.round(savedCrop / nextRect.scaleRatio),
            minGuidePx,
            maxGuidePx
          );
          return {
            size: initialSize,
            width: initialSize,
            height: initialSize,
            x: Math.round((nextRect.renderedWidth - initialSize) / 2),
            y: Math.round((nextRect.renderedHeight - initialSize) / 2),
          };
        }
        const nextSize = clamp(prev.size, minGuidePx, maxGuidePx);
        const nextWidth = clamp(prev.width ?? nextSize, minGuidePx, nextRect.renderedWidth);
        const nextHeight = clamp(prev.height ?? nextSize, minGuidePx, nextRect.renderedHeight);
        return {
          size: nextSize,
          width: nextWidth,
          height: nextHeight,
          x: clamp(prev.x, 0, Math.max(0, nextRect.renderedWidth - nextWidth)),
          y: clamp(prev.y, 0, Math.max(0, nextRect.renderedHeight - nextHeight)),
        };
      });
    },
    [imgRef, getBounds, storageKey]
  );

  useEffect(() => {
    initializedRef.current = false;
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
        const nextX = clamp(
          Math.round(cx - nextSize / 2),
          0,
          Math.max(0, rect.renderedWidth - nextSize)
        );
        const nextY = clamp(
          Math.round(cy - nextSize / 2),
          0,
          Math.max(0, rect.renderedHeight - nextSize)
        );
        return { x: nextX, y: nextY, size: nextSize };
      });
    },
    [rect, minGuidePx, maxGuidePx]
  );

  const getCalibratedParams = useCallback(() => {
    const el = imgRef.current;
    if (el && el.naturalWidth > 0) {
      const domRect = el.getBoundingClientRect();
      if (domRect.width > 0) {
        const scaleRatio = el.naturalWidth / domRect.width;
        const calibratedCropSize = clamp(Math.round(box.size * scaleRatio), 80, 1600);
        const autoStride = clamp(Math.round(calibratedCropSize * 0.35), 25, 800);
        return { calibratedCropSize, autoStride };
      }
    }
    return computeCalibratedParams(box.size, rect?.scaleRatio || 1);
  }, [imgRef, box.size, rect]);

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
    getCalibratedParams,
    syncRect,
  };
}
