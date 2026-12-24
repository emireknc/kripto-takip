import { useEffect } from "react";
import type { NewsResponse } from "@/lib/news/types";
import { createStore, useStore } from "@/lib/store";

export const news = createStore<{ data: NewsResponse | null; error: boolean }>({ data: null, error: false });
let users = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

async function refresh() {
  clearTimeout(timer);
  let ok = false;
  try {
    const res = await fetch("/api/news", { signal: AbortSignal.timeout(20_000) });
    if (res.ok) {
      news.set({ data: await res.json(), error: false });
      ok = true;
    }
  } catch {
    // Reported below.
  }
  if (!ok) news.set((p) => ({ ...p, error: true }));
  if (users) timer = setTimeout(refresh, ok ? 180_000 : 20_000);
}

export function useNews() {
  useEffect(() => {
    if (users++ === 0) void refresh();
    return () => {
      if (--users === 0) clearTimeout(timer);
    };
  }, []);
  return useStore(news);
}
