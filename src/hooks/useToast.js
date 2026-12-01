import { useState, useRef, useCallback, useEffect } from "react";

export function useToast(durationMs = 2600) {
  const [message, setMessage] = useState("");
  const timerRef = useRef(null);

  const toast = useCallback(
    (msg) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setMessage(msg);
      timerRef.current = setTimeout(() => {
        setMessage("");
        timerRef.current = null;
      }, durationMs);
    },
    [durationMs]
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { message, toast };
}
