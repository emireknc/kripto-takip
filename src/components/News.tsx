"use client";

import { useEffect, useMemo } from "react";
import { ago } from "@/lib/format";
import { mentions } from "@/lib/news/match";
import type { NewsResponse, Sentiment } from "@/lib/news/types";
import { createStore, useStore } from "@/lib/store";
import { coins } from "@/state/market";
import { watchlist } from "@/state/settings";
import { Message, Panel, useNow } from "./ui";

const news = createStore<{ data: NewsResponse | null; error: boolean }>({ data: null, error: false });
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

function useNews() {
  useEffect(() => {
    if (users++ === 0) void refresh();
    return () => {
      if (--users === 0) clearTimeout(timer);
    };
  }, []);
  return useStore(news);
}

const LABEL: Record<Sentiment, [string, string]> = {
  up: ["Yükseliş", "text-up"],
  down: ["Düşüş", "text-down"],
  neutral: ["Nötr", "text-muted"],
};

/** News for one coin, or for the whole watchlist. */
export function NewsPanel({ base }: { base?: string }) {
  const { data, error } = useNews();
  const now = useNow();
  const ids = useStore(watchlist);
  const { byId } = useStore(coins);

  const items = useMemo(() => {
    const bases = base ? [base] : ids.map((id) => byId.get(id)?.base ?? id.replace(/USDT$/, ""));
    return (data?.items ?? [])
      .map((n) => ({ ...n, tags: bases.filter((b) => mentions(b, `${n.title} ${n.summary}`)) }))
      .filter((n) => n.tags.length)
      .slice(0, 20);
  }, [data, base, ids, byId]);

  return (
    <Panel title={base ? `${base} haberleri` : "Takip listenin haberleri"} note="otomatik etiket">
      {error && <Message error>Haberler {data ? "güncellenemedi" : "yüklenemedi"}. Yeniden deneniyor.</Message>}
      {!data ? (
        !error && <Message>Haberler yükleniyor…</Message>
      ) : (
        <>
          {items.length ? (
            <ul className="max-h-[70vh] overflow-y-auto">
              {items.map((n) => (
                <li key={n.url} className="border-b border-line p-3 last:border-0">
                  <a href={n.url} target="_blank" rel="noopener noreferrer" lang="en" className="font-medium hover:underline">
                    {n.title}
                  </a>
                  {n.summary && (
                    <p lang="en" className="mt-1 line-clamp-2 text-sm text-muted">
                      {n.summary}
                    </p>
                  )}
                  <p className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-muted">
                    <span className={`font-semibold ${LABEL[n.sentiment][1]}`}>{LABEL[n.sentiment][0]}</span>
                    <span>{n.source}</span>
                    {now > 0 && <span>{ago(n.time, now)}</span>}
                    {!base && <span>{n.tags.join(", ")}</span>}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <Message>Son üç günde {base ? "bu coinle" : "listendeki coinlerle"} ilgili haber bulunamadı.</Message>
          )}
          {data.failed.length > 0 && (
            <p className="border-t border-line p-3 text-xs text-warn">Şu an ulaşılamayan kaynaklar: {data.failed.join(", ")}</p>
          )}
        </>
      )}
    </Panel>
  );
}
