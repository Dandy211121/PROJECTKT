import React, { useRef } from "react";
import { clamp } from "../../lib/calibration.js";

/**
 * Overlay bingkai kalibrasi interaktif (drag & resize 1:1) di atas area gambar aktual.
 */
export function CropCalibrationOverlay({
  rect,
  box,
  minGuidePx,
  maxGuidePx,
  onBoxChange,
}) {
  const dragStateRef = useRef(null);

  if (!rect || rect.renderedWidth <= 0 || rect.renderedHeight <= 0) {
    return null;
  }

  const startInteraction = (mode, e) => {
    e.stopPropagation();
    e.preventDefault();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startBox = { ...box };
    dragStateRef.current = { mode, startClientX, startClientY, startBox };

    const handleMove = (moveEvent) => {
      const active = dragStateRef.current;
      if (!active) return;
      const dx = moveEvent.clientX - active.startClientX;
      const dy = moveEvent.clientY - active.startClientY;

      if (active.mode === "move") {
        const nextX = clamp(
          Math.round(active.startBox.x + dx),
          0,
          Math.max(0, rect.renderedWidth - active.startBox.size)
        );
        const nextY = clamp(
          Math.round(active.startBox.y + dy),
          0,
          Math.max(0, rect.renderedHeight - active.startBox.size)
        );
        onBoxChange({ ...active.startBox, x: nextX, y: nextY });
      } else if (active.mode === "resize") {
        const delta = Math.round((dx + dy) / 2);
        const nextSize = clamp(active.startBox.size + delta, minGuidePx, maxGuidePx);
        const nextX = clamp(
          active.startBox.x,
          0,
          Math.max(0, rect.renderedWidth - nextSize)
        );
        const nextY = clamp(
          active.startBox.y,
          0,
          Math.max(0, rect.renderedHeight - nextSize)
        );
        onBoxChange({ x: nextX, y: nextY, size: nextSize });
      }
    };

    const handleUp = () => {
      dragStateRef.current = null;
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  const labelInsideTop = box.y < 30;

  return (
    <div
      className="cal-image-stage"
      style={{
        left: `${rect.offsetX}px`,
        top: `${rect.offsetY}px`,
        width: `${rect.renderedWidth}px`,
        height: `${rect.renderedHeight}px`,
      }}
    >
      <div
        className="cal-guide-box"
        style={{
          left: `${box.x}px`,
          top: `${box.y}px`,
          width: `${box.size}px`,
          height: `${box.size}px`,
        }}
        onPointerDown={(e) => startInteraction("move", e)}
        role="application"
        aria-label="Bingkai kalibrasi ukuran buah kakao"
      >
        <div className={`cal-guide-label ${labelInsideTop ? "inside" : ""}`}>
          Geser &amp; paskan 1 buah kakao ke area dalam
        </div>
        <div className="cal-guide-inner" />
        <button
          type="button"
          className="cal-resize-handle"
          aria-label="Ubah ukuran bingkai kalibrasi"
          title="Tarik untuk mengubah ukuran bingkai"
          onPointerDown={(e) => startInteraction("resize", e)}
        >
          <span className="cal-resize-grip" />
        </button>
      </div>
    </div>
  );
}
