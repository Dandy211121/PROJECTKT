import { useState, useEffect, useCallback } from "react";
import { DEFAULT_ROUTE } from "../config/navigation.js";

const readHashRoute = () => window.location.hash.slice(1) || DEFAULT_ROUTE;

export function useHashRoute() {
  const [page, setPage] = useState(readHashRoute);

  useEffect(() => {
    const handleHashChange = () => {
      setPage(readHashRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const navigate = useCallback((nextPage) => {
    window.location.assign(`#${nextPage}`);
  }, []);

  return { page, navigate };
}
