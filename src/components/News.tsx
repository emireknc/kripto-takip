"use client";

import { useEffect, useMemo, useState } from "react";
import { ago } from "@/lib/format";
import { mentions } from "@/lib/news/match";
import { googleTranslateUrl, QuotaError, toTurkish } from "@/lib/news/translate";
import type { NewsItem, NewsResponse, Sentiment } from "@/lib/news/types";
import { createPersistentStore, createStore, useStore } from "@/lib/store";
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

interface Translation {
  url: string;
  title: string;
  summary: string;
}

/** Kept on this device so the same news never uses the daily limit twice. */
const translations = createPersistentStore<Translation[]>("translations.v1", [], (raw) => (Array.isArray(raw) ? raw : []));

function NewsRow({ item, tags, now }: { item: NewsItem; tags: string[]; now: number }) {
  const saved = useStore(translations).find((t) => t.url === item.url);
  const [turkish, setTurkish] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "failed" | "quota">("idle");
  const shown = turkish && saved ? saved : item;
  const lang = shown === item ? "en" : "tr";

  const translate = async () => {
    if (saved) return setTurkish(!turkish);
    setState("loading");
    try {
      const [title, summary] = await Promise.all([toTurkish(item.title), item.summary ? toTurkish(item.summary) : ""]);
      translations.set((p) => [{ url: item.url, title, summary }, ...p].slice(0, 100));
      setTurkish(true);
      setState("idle");
    } catch (e) {
      setState(e instanceof QuotaError ? "quota" : "failed");
    }
  };

  return (
    <li className="border-b border-line p-3 last:border-0">
      <a href={item.url} target="_blank" rel="noopener noreferrer" lang={lang} className="font-medium hover:underline">
        {shown.title}
      </a>
      {shown.summary && (
        <p lang={lang} className="mt-1 line-clamp-3 text-sm text-muted">
          {shown.summary}
        </p>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted">
        <span className={`font-semibold ${LABEL[item.sentiment][1]}`}>{LABEL[item.sentiment][0]}</span>
        <span>{item.source}</span>
        {now > 0 && <span>{ago(item.time, now)}</span>}
        {tags.length > 0 && <span>{tags.join(", ")}</span>}
        <button onClick={translate} disabled={state === "loading"} className="min-h-9 cursor-pointer text-accent hover:underline">
          {state === "loading" ? "Çevriliyor…" : lang === "tr" ? "Orijinalini göster" : "Türkçeye çevir"}
        </button>
        {lang === "tr" && <span>otomatik çeviri</span>}
      </div>
      {(state === "failed" || state === "quota") && (
        <p role="alert" className="text-xs text-warn">
          {state === "quota" ? "Bugünkü ücretsiz çeviri hakkı doldu." : "Çeviri alınamadı, tekrar deneyebilirsin."}{" "}
          <a
            href={googleTranslateUrl(`${item.title}\n\n${item.summary}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline"
          >
            Google Çeviri’de aç
          </a>
        </p>
      )}
    </li>
  );
}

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
                <NewsRow key={n.url} item={n} tags={base ? [] : n.tags} now={now} />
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
