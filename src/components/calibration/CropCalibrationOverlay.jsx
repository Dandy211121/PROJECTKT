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
        const activeWidth = active.startBox.width ?? active.startBox.size;
        const activeHeight = active.startBox.height ?? active.startBox.size;
        const nextX = clamp(
          Math.round(active.startBox.x + dx),
          0,
          Math.max(0, rect.renderedWidth - activeWidth)
        );
        const nextY = clamp(
          Math.round(active.startBox.y + dy),
          0,
          Math.max(0, rect.renderedHeight - activeHeight)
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
        onBoxChange({
          x: nextX,
          y: nextY,
          size: nextSize,
          width: nextSize,
          height: nextSize,
        });
      } else if (active.mode === "resize-x") {
        const currentWidth = active.startBox.width ?? active.startBox.size;
        const nextWidth = clamp(currentWidth + dx, minGuidePx, rect.renderedWidth - active.startBox.x);
        onBoxChange({ ...active.startBox, width: Math.round(nextWidth) });
      } else if (active.mode === "resize-y") {
        const currentHeight = active.startBox.height ?? active.startBox.size;
        const nextHeight = clamp(currentHeight + dy, minGuidePx, rect.renderedHeight - active.startBox.y);
        onBoxChange({ ...active.startBox, height: Math.round(nextHeight) });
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
  const boxWidth = box.width ?? box.size;
  const boxHeight = box.height ?? box.size;

  return (
    <div className="cal-image-stage">
      <div
        className="cal-guide-box"
        style={{
          left: `${box.x}px`,
          top: `${box.y}px`,
          width: `${boxWidth}px`,
          height: `${boxHeight}px`,
        }}
        onPointerDown={(e) => startInteraction("move", e)}
        role="application"
        aria-label="Bingkai kalibrasi ukuran buah kakao"
      >
        <div className={`cal-guide-label ${labelInsideTop ? "inside" : ""}`}>
          Area kalibrasi
        </div>
        <div className="cal-guide-inner" />
        <button
          type="button"
          className="cal-resize-edge cal-resize-edge-x"
          aria-label="Ubah lebar area kalibrasi"
          onPointerDown={(e) => startInteraction("resize-x", e)}
        />
        <button
          type="button"
          className="cal-resize-edge cal-resize-edge-y"
          aria-label="Ubah tinggi area kalibrasi"
          onPointerDown={(e) => startInteraction("resize-y", e)}
        />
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
