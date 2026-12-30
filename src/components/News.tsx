"use client";

import { useMemo, useState } from "react";
import { ago } from "@/lib/format";
import { summarizeDay, type CoinNews } from "@/lib/news/digest";
import { isGeneral } from "@/lib/news/general";
import { mentions } from "@/lib/news/match";
import { googleTranslateUrl, QuotaError, toTurkish } from "@/lib/news/translate";
import type { NewsItem, Sentiment } from "@/lib/news/types";
import { createPersistentStore, useStore } from "@/lib/store";
import { coins } from "@/state/market";
import { useNews } from "@/state/news";
import { watchlist } from "@/state/settings";
import { Message, Panel, useNow } from "./ui";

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
  const titleLang = item.ai ? "tr" : lang;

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
      <a href={item.url} target="_blank" rel="noopener noreferrer" lang={titleLang} className="font-medium hover:underline">
        {shown === item && item.ai ? item.ai.title : shown.title}
      </a>
      {item.ai?.reason && <p className="mt-1 text-sm">{item.ai.reason}</p>}
      {shown.summary && (
        <p lang={lang} className="mt-1 line-clamp-3 text-sm text-muted">
          {shown.summary}
        </p>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted">
        <span className={`font-semibold ${LABEL[item.sentiment][1]}`}>{LABEL[item.sentiment][0]}</span>
        <span>{item.source}</span>
        {now > 0 && <span>{ago(item.time, now)}</span>}
        {item.ai && <span>yapay zekâ yorumu</span>}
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

const MOOD: Record<Sentiment, string> = {
  up: "olumlu haberler ağır basıyor, alım isteği artabilir",
  down: "olumsuz haberler ağır basıyor, satış baskısı görülebilir",
  neutral: "haberlerden net bir yön çıkmıyor",
};

/** One line per watched coin; choosing a coin filters the list below. */
function MyCoins({ coins, chosen, choose }: { coins: CoinNews[]; chosen: string | null; choose: (base: string | null) => void }) {
  const withNews = coins.filter((c) => c.count);
  const without = coins.filter((c) => !c.count).map((c) => c.base);
  return (
    <div className="border-b border-line p-3">
      <p className="text-sm text-muted">
        {withNews.length
          ? "Takip listendeki coinler için son 24 saatin özeti. Coine basınca yalnızca onun haberleri kalır."
          : "Son 24 saatte takip listendeki coinlerle ilgili haber çıkmadı."}
      </p>
      <ul className="mt-1">
        {withNews.map((c) => (
          <li key={c.base}>
            <button
              aria-pressed={chosen === c.base}
              onClick={() => choose(chosen === c.base ? null : c.base)}
              className="flex min-h-9 w-full cursor-pointer flex-wrap items-baseline gap-x-3 rounded px-2 py-1.5 text-left text-sm hover:bg-raised aria-pressed:bg-raised"
            >
              <strong className="w-12">{c.base}</strong>
              <span className={`w-16 text-xs font-semibold ${LABEL[c.mood][1]}`}>{LABEL[c.mood][0]}</span>
              <span className="min-w-0 flex-1 basis-52">
                {c.count} haber ({c.up} yükseliş, {c.down} düşüş): {MOOD[c.mood]}.
              </span>
            </button>
          </li>
        ))}
      </ul>
      {withNews.length > 0 && without.length > 0 && (
        <p className="mt-1 px-2 text-xs text-muted">Son 24 saatte haberi çıkmayanlar: {without.join(", ")}</p>
      )}
      {chosen && (
        <button onClick={() => choose(null)} className="chip mt-1 text-accent">
          Hepsini göster
        </button>
      )}
    </div>
  );
}

/** News for one coin, or for the whole watchlist. */
export function NewsPanel({ base }: { base?: string }) {
  const { data, error } = useNews();
  const now = useNow();
  const ids = useStore(watchlist);
  const { byId } = useStore(coins);

  const [picked, setPicked] = useState<string | null>(null);

  const bases = useMemo(
    () => (base ? [base] : ids.map((id) => byId.get(id)?.base ?? id.replace(/USDT$/, ""))),
    [base, ids, byId],
  );
  // The picked coin may have been removed from the watchlist since.
  const chosen = picked && bases.includes(picked) ? picked : null;
  const items = useMemo(
    () =>
      (data?.items ?? [])
        .map((n) => ({ ...n, tags: bases.filter((b) => mentions(b, `${n.title} ${n.summary}`)) }))
        .filter((n) => (chosen ? n.tags.includes(chosen) : n.tags.length))
        .slice(0, 20),
    [data, bases, chosen],
  );
  const mine = useMemo(
    () => (!base && data && now > 0 ? summarizeDay(data.items, now, bases).coins : []),
    [base, data, now, bases],
  );

  return (
    <Panel
      title={base ? `${base} haberleri` : "Seni ilgilendiren haberler"}
      note={base ? "otomatik etiket" : "takip listene göre, otomatik"}
    >
      {error && <Message error>Haberler {data ? "güncellenemedi" : "yüklenemedi"}. Yeniden deneniyor.</Message>}
      {!data ? (
        !error && <Message>Haberler yükleniyor…</Message>
      ) : (
        <>
          {mine.length > 0 && <MyCoins coins={mine} chosen={chosen} choose={setPicked} />}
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

/** The US economy and what moves the whole market, whatever coins are followed. */
export function GeneralNews() {
  const { data, error } = useNews();
  const now = useNow();
  const items = useMemo(() => (data?.items ?? []).filter(isGeneral).slice(0, 20), [data]);
  return (
    <Panel title="Genel haberler" note="ABD ekonomisi ve tüm piyasa">
      {error && <Message error>Haberler {data ? "güncellenemedi" : "yüklenemedi"}. Yeniden deneniyor.</Message>}
      {!data ? (
        !error && <Message>Haberler yükleniyor…</Message>
      ) : items.length ? (
        <ul className="max-h-[70vh] overflow-y-auto">
          {items.map((n) => (
            <NewsRow key={n.url} item={n} tags={[]} now={now} />
          ))}
        </ul>
      ) : (
        <Message>Son üç günde tüm piyasayı ilgilendiren haber bulunamadı.</Message>
      )}
    </Panel>
  );
}

/** What the last 24 hours of news were about and what that may mean. */
export function DailyDigest() {
  const { data, error } = useNews();
  const now = useNow();
  const [open, setOpen] = useState<string | null>(null);
  const digest = useMemo(() => data && now > 0 && summarizeDay(data.items, now), [data, now]);

  return (
    <Panel title="Günün haber özeti" note="son 24 saat, otomatik">
      {error && <Message error>Haberler {data ? "güncellenemedi" : "yüklenemedi"}. Yeniden deneniyor.</Message>}
      {!digest ? (
        !error && <Message>Özet hazırlanıyor…</Message>
      ) : !digest.total ? (
        <Message>Son 24 saatte haber bulunamadı.</Message>
      ) : (
        <>
          <div className="space-y-2 p-3">
            <p>{digest.overview}</p>
            <p className="flex flex-wrap gap-x-4 text-sm">
              <span className="text-muted">{digest.total} haber</span>
              <span className="text-up">{digest.counts.up} yükseliş</span>
              <span className="text-down">{digest.counts.down} düşüş</span>
              <span className="text-muted">{digest.counts.neutral} nötr</span>
            </p>
          </div>
          <ul className="border-t border-line">
            {digest.topics.map((t) => (
              <li key={t.name} className="border-b border-line last:border-0">
                <button
                  onClick={() => setOpen(open === t.name ? null : t.name)}
                  aria-expanded={open === t.name}
                  className="w-full cursor-pointer p-3 text-left hover:bg-raised"
                >
                  <span className="flex flex-wrap items-baseline gap-x-3">
                    <span className="font-semibold">{t.name}</span>
                    <span className="text-xs text-muted">{t.count} haber</span>
                    <span className={`text-xs font-semibold ${LABEL[t.mood][1]}`}>{LABEL[t.mood][0]}</span>
                    <span className="ml-auto text-xs text-accent">
                      {open === t.name ? "Haberleri gizle" : "Haberleri göster"}
                    </span>
                  </span>
                  <span className="mt-1 block text-sm text-muted">{t.effect}</span>
                </button>
                {open === t.name && (
                  <ul className="border-t border-line bg-bg">
                    {t.headlines.map((n) => (
                      <NewsRow key={n.url} item={n} tags={[]} now={now} />
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          <p className="border-t border-line p-3 text-xs text-muted">
            Haber başlıklarından sabit kurallarla hazırlanır, tahmin niteliğindedir. Yatırım tavsiyesi değildir.
          </p>
        </>
      )}
    </Panel>
  );
}
