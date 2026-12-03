const API_BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const WS_BASE_URL = import.meta.env.VITE_WS_URL || "ws://127.0.0.1:8000";

/**
 * Memeriksa status kesehatan backend FastAPI
 */
export async function checkBackendHealth() {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${API_BASE_URL}/`, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) return { online: false, error: `HTTP ${res.status}` };
    const data = await res.json();
    let modelStatus = null;
    try {
      const modelRes = await fetch(`${API_BASE_URL}/api/v1/models/status`, {
        signal: controller.signal,
      });
      if (modelRes.ok) modelStatus = await modelRes.json();
    } catch {
      modelStatus = null;
    }
    return {
      online: true,
      aiReady: modelStatus?.ready_for_inference === true,
      modelStatus,
      data,
    };
  } catch (err) {
    return { online: false, error: err.message };
  }
}

/**
 * Mengambil ringkasan analitik kematangan dari backend
 */
async function fetchReadOnlyApi(path, signal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 5000);
  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/${path}`, {
      signal: controller.signal,
    });
    if (response.status === 503) throw new Error("Database MySQL tidak tersedia.");
    if (!response.ok) throw new Error("Data deteksi gagal dimuat.");
    return await response.json();
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

export const fetchAnalyticsSummary = (signal) => fetchReadOnlyApi("analytics/summary", signal);
export const fetchAnalyticsTrend = (period, signal) =>
  fetchReadOnlyApi(`analytics/trend?${new URLSearchParams({ period })}`, signal);
export const fetchAnalyticsHistory = (limit, signal, { savedOnly = false } = {}) =>
  fetchReadOnlyApi(`analytics/history?${new URLSearchParams({ limit, saved_only: savedOnly })}`, signal);

/**
 * Mengambil daftar kamera CCTV terdaftar dari backend
 */
export const fetchCameras = (signal) => fetchReadOnlyApi("cctv/cameras", signal);

/**
 * Mendapatkan URL live streaming video CCTV MJPEG teranotasi AI
 */
export function getCctvStreamUrl(cameraId) {
  return `${API_BASE_URL}/api/v1/cctv/stream/${encodeURIComponent(cameraId)}`;
}

/**
 * Mengirim gambar frame webcam atau foto file ke backend untuk deteksi ensemble PyTorch (Sliding Window + NMS)
 */
export async function detectFrameWithAI(imageBlobOrFile, {
  calibration, cropSize, cameraId, preview = false,
} = {}) {
  const formData = new FormData();
  formData.append("file", imageBlobOrFile, imageBlobOrFile.name || "frame.jpg");
  if (calibration) {
    for (const field of ["x", "y", "width", "height"]) formData.append(`roi_${field}`, String(calibration[field]));
  }

  const query = new URLSearchParams();
  if (cropSize != null) query.set("crop_size", String(cropSize));
  if (cameraId) query.set("camera_id", String(cameraId));
  if (preview) query.set("preview", "true");

  const res = await fetch(`${API_BASE_URL}/api/v1/detect/frame?${query.toString()}`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    throw new Error(payload.detail?.message || "Gagal menganalisis gambar.");
  }

  return res.json();
}

export async function detectRoiWithAI(imageBlobOrFile, roi) {
  const formData = new FormData();
  formData.append("file", imageBlobOrFile, "frame.jpg");
  formData.append("roi_x", String(roi.x));
  formData.append("roi_y", String(roi.y));
  formData.append("roi_width", String(roi.width));
  formData.append("roi_height", String(roi.height));

  const res = await fetch(`${API_BASE_URL}/api/v1/detect/roi`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    const detail =
      payload?.detail?.message ||
      payload?.detail ||
      res.statusText;
    throw new Error(`Gagal deteksi ROI: ${detail}`);
  }

  return res.json();
}

export async function saveDetectionResult(resultId) {
  const res = await fetch(`${API_BASE_URL}/api/v1/results/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ result_id: resultId }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(body?.detail?.message || "Hasil belum dapat disimpan.");
    error.code = body?.detail?.code;
    throw error;
  }
  if (!Number.isSafeInteger(body.session_id) || body.session_id < 1) {
    throw new Error("Server belum mengonfirmasi sesi tersimpan. Coba lagi.");
  }
  return body;
}

/**
 * #3. Alias kompatibilitas mundur deteksi ensemble sliding window
 */
export async function predictSlidingWindowEnsemble(imageBlobOrFile, options = {}) {
  return detectFrameWithAI(imageBlobOrFile, options);
}

/**
 * #7. Mengunggah foto snapshot manual dan menghasilkan log deteksi AI
 */
export async function saveCctvSnapshot(imageBlobOrFile, { cropSize, cameraId } = {}) {
  const formData = new FormData();
  formData.append("file", imageBlobOrFile, "snapshot.jpg");

  const query = new URLSearchParams();
  if (cropSize != null) query.set("crop_size", String(cropSize));
  if (cameraId) query.set("camera_id", String(cameraId));
  const res = await fetch(`${API_BASE_URL}/api/v1/cctv/snapshot?${query}`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Gagal menyimpan snapshot: ${res.statusText} (${errorText})`);
  }

  return res.json();
}

/**
 * Membuka koneksi WebSocket untuk menerima telemetri bounding box real-time dari kamera CCTV
 */
export function connectCameraWebSocket(cameraId, onData, onError) {
  let ws;
  let isClosed = false;

  function connect() {
    if (isClosed) return;
    try {
      ws = new WebSocket(`${WS_BASE_URL}/api/v1/cctv/ws/${encodeURIComponent(cameraId)}`);
      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          onData?.(parsed);
        } catch (e) {
          console.error("Gagal memproses data telemetry WebSocket:", e);
        }
      };
      ws.onerror = (err) => {
        onError?.(err);
      };
      ws.onclose = () => {
        if (!isClosed) {
          setTimeout(connect, 3000);
        }
      };
    } catch (err) {
      onError?.(err);
    }
  }

  connect();

  return () => {
    isClosed = true;
    if (ws) ws.close();
  };
}

export { API_BASE_URL, WS_BASE_URL };
