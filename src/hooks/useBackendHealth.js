import { useState, useEffect, useCallback } from "react";
import { checkBackendHealth } from "../lib/api.js";

export function useBackendHealth(pollIntervalMs = 8000) {
  const [backendStatus, setBackendStatus] = useState({
    online: false,
    checking: true,
  });

  const verifyBackend = useCallback(async () => {
    const res = await checkBackendHealth();
    setBackendStatus({
      online: res.online,
      aiReady: res.aiReady,
      modelStatus: res.modelStatus,
      checking: false,
      data: res.data,
    });
    return res;
  }, []);

  useEffect(() => {
    let mounted = true;
    const runCheck = () => {
      checkBackendHealth().then((res) => {
        if (mounted) {
          setBackendStatus({
            online: res.online,
            aiReady: res.aiReady,
            modelStatus: res.modelStatus,
            checking: false,
            data: res.data,
          });
        }
      });
    };

    runCheck();
    const interval = setInterval(runCheck, pollIntervalMs);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [pollIntervalMs]);

  return { backendStatus, verifyBackend };
}
