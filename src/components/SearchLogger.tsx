"use client";

import { useEffect } from "react";

/** Stores the search query (server API + local history) for personalized auto-suggestions. */
export default function SearchLogger({ query }: { query: string }) {
  useEffect(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return;
    try {
      const raw = localStorage.getItem("mf_search_history");
      const list: string[] = raw ? JSON.parse(raw) : [];
      const next = [q, ...list.filter((x) => x !== q)].slice(0, 20);
      localStorage.setItem("mf_search_history", JSON.stringify(next));
    } catch {
      // ignore local storage errors
    }
    const t = setTimeout(() => {
      fetch("/api/search-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
        keepalive: true,
      }).catch(() => undefined);
    }, 700);
    return () => clearTimeout(t);
  }, [query]);
  return null;
}
