/**
 * Menggambar frame elemen <video> ke canvas baru dengan opsi pembatasan lebar maksimum.
 */
export function captureVideoFrameToCanvas(video, maxWidth = null) {
  if (!video || !video.videoWidth || !video.videoHeight) return null;
  const scale = maxWidth ? Math.min(1, maxWidth / video.videoWidth) : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Mengonversi canvas menjadi Blob secara asinkron.
 */
export function canvasToBlob(canvas, type = "image/jpeg", quality = 0.9) {
  return new Promise((resolve) => {
    if (!canvas) {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}
