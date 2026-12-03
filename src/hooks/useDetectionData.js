import { useCallback, useEffect, useState } from "react";

export function useDetectionData(load, backendOnline, parameter) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal, parameter)
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult({ data, load, backendOnline, parameter, attempt });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          const message = error.name === "AbortError" || error instanceof TypeError
            ? "Koneksi ke backend tidak tersedia."
            : error.message;
          setResult({ error: message, load, backendOnline, parameter, attempt });
        }
      });
    return () => controller.abort();
  }, [load, backendOnline, parameter, attempt]);

  const current = result?.load === load && result.backendOnline === backendOnline
    && result.parameter === parameter && result.attempt === attempt;
  return current ? { ...result, retry } : { loading: true, retry };
}
