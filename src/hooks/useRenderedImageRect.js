import { useState, useEffect } from "react";
import { computeRenderedImageRect } from "../lib/calibration.js";

/**
 * Mengukur dimensi gambar aktual (object-fit: contain) agar overlay bounding box akurat.
 */
export function useRenderedImageRect(imgRef, active, depsKey) {
  const [rect, setRect] = useState(null);

  useEffect(() => {
    if (!active) return;
    const el = imgRef.current;
    if (!el) return;

    const updateRect = () => {
      const next = computeRenderedImageRect(el);
      if (next) setRect(next);
    };

    if (el.complete && el.naturalWidth > 0) {
      updateRect();
    } else {
      el.addEventListener("load", updateRect);
    }

    let ro;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(updateRect);
      ro.observe(el);
    }
    window.addEventListener("resize", updateRect);

    return () => {
      el.removeEventListener("load", updateRect);
      ro?.disconnect();
      window.removeEventListener("resize", updateRect);
    };
  }, [imgRef, active, depsKey]);

  return rect;
}
