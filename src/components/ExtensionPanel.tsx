"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { coinFor, COINGLASS, parseInstall, parseState, timeframeFor, type ChartState, type Install } from "@/lib/extension";
import { price } from "@/lib/format";
import { useStore } from "@/lib/store";
import { useAnalysis } from "@/state/analyses";
import { connectJournal } from "@/state/journal";
import { coins, useTicker } from "@/state/market";
import { watchlist } from "@/state/settings";
import { useZones } from "@/state/zones";
import type { AnalysisTimeframe } from "@/lib/analysis";
import type { Coin } from "@/lib/types";
import manifest from "../../extension/manifest.json";
import { JournalPanel } from "./Journal";
import { LearnPanel } from "./Learn";
import { LevelScan } from "./LevelScan";
import { GeneralNews, NewsPanel } from "./News";
import { RiskPanel } from "./RiskPanel";
import { Message, Panel } from "./ui";
import { ZonesPanel } from "./ZonesPanel";

/** The coins the visitor follows. The extension keeps the list, so a change is asked of it. */
function MyList({ list }: { list: string[] }) {
  return (
    <Panel title="Listem" note="çıkarana kadar takipte">
      {list.length ? (
        <ul className="flex flex-wrap gap-2 p-3">
          {list.map((base) => (
            <li key={base} className="flex items-center rounded bg-raised pl-3 text-sm font-semibold">
              {base}
              <button
                aria-label={`${base} listemden çıkar`}
                onClick={() => window.parent.postMessage({ type: "follow", base, on: false }, COINGLASS)}
                className="btn-icon"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Message>Listen boş. Coini açıp sağdaki “Bu coini listeme ekle” düğmesine bas.</Message>
      )}
    </Panel>
  );
}

function CoinPart({ coin, state, tf }: { coin: Coin; state: ChartState; tf: AnalysisTimeframe }) {
  const current = useTicker(coin.id)?.price;
  // Kept ready so that a saved trade also stores the score of that moment.
  useAnalysis(coin.id, "15m");
  const { data, error } = useAnalysis(coin.id, tf);
  const bins = useZones(coin.id, data);
  const { position, tools, lines, list, wants } = state;
  const mini = state.view === "mini";
  const drawn = useMemo(
    () => position && { ...position, tools, lines, decimals: coin.decimals },
    [position, tools, lines, coin.decimals],
  );
  const far = position && current && Math.abs(position.entry / current - 1) > 0.5;
  return (
    <>
      {!mini && (
        <div className="flex flex-wrap items-baseline gap-x-3 px-1">
          <h1 className="text-lg font-bold">
            {coin.base}
            <span className="font-normal text-muted">/USDT</span>
          </h1>
          <span className="num font-semibold">{current ? price(current, coin.decimals) : "—"}</span>
          <span className="text-xs text-muted">Binance {coin.market === "futures" ? "vadeli" : "spot"}</span>
        </div>
      )}
      {state.symbol !== coin.id || state.exchange !== "Binance" ? (
        <p className="px-1 text-sm text-warn">
          CoinGlass’taki grafik {state.exchange} {state.symbol}. Buradaki hesap Binance {coin.id} verisiyle yapılıyor, fiyatlar az da
          olsa farklı olabilir.
        </p>
      ) : null}
      {far && <p className="px-1 text-sm text-warn">Kutudaki fiyat şu anki fiyattan çok uzak. Doğru coin mi, kontrol et.</p>}
      {!mini && (
        <p className="px-1 text-sm text-muted">
          {state.status === "unreadable"
            ? "CoinGlass sayfası değişmiş, çizim okunamıyor. Fiyatları elle girebilirsin; bunu bize haber ver."
            : position
              ? "Kutundaki fiyatlar aşağıya yazıldı. Kutuyu oynatırsan burası da değişir."
              : "Grafikte Long veya Short kutusu çiz, fiyatlar kendiliğinden gelsin. Elle de yazabilirsin."}
        </p>
      )}
      {!mini && <LevelScan wants={wants} />}
      {!mini && list && (
        <>
          <MyList list={list} />
          {list.some((b) => b !== coin.base) && <NewsPanel />}
        </>
      )}
      {!mini && <GeneralNews />}
      {!mini && <NewsPanel key={`news-${coin.id}`} base={coin.base} />}
      {!mini && error && !data && <Message error>Likidasyon bölgeleri yüklenemedi: {error} Yeniden deneniyor.</Message>}
      {!mini && <ZonesPanel coin={coin} bins={bins} current={current ?? data?.price ?? 0} />}
      <RiskPanel key={coin.id} coin={coin} tf={tf} current={current} drawn={drawn} onFull={mini ? openFull : undefined} />
      {!mini && (
        <>
          <LearnPanel key={`${coin.id}-${tf}`} coin={coin} tf={tf} />
          <JournalPanel coin={coin} />
          <button onClick={() => window.parent.postMessage({ type: "learn" }, COINGLASS)} className="btn w-full bg-accent/20 text-accent">
            Eğitime tekrar bak
          </button>
        </>
      )}
    </>
  );
}

/** Asks the extension for the full panel. */
const openFull = () => window.parent.postMessage({ type: "full" }, COINGLASS);

/** What the browser extension shows next to the CoinGlass chart. */
export function ExtensionPanel() {
  const [state, setState] = useState<ChartState | null>(null);
  const [install, setInstall] = useState<Install | null>(null);
  const { byId, list, error } = useStore(coins);
  const root = useRef<HTMLDivElement>(null);
  const mini = state?.view === "mini";

  // The card is as tall as what it says.
  useEffect(() => {
    const el = root.current;
    if (!mini || !el) return;
    const observer = new ResizeObserver(() => {
      // Nothing is measured while the card is hidden. The rest is the page's own padding.
      if (el.offsetHeight) window.parent.postMessage({ type: "size", height: el.offsetHeight + 24 }, COINGLASS);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [mini]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent || e.origin !== COINGLASS) return;
      const known = parseInstall(e.data);
      if (known) {
        connectJournal(known.code.toLowerCase());
        setInstall(known);
      }
      const next = parseState(e.data);
      if (!next) return;
      // Keeps the last coin while the chart is briefly unreadable.
      // The news of the followed coins comes from the same list as on the site.
      if (next.list) {
        const ids = next.list.map((b) => `${b}USDT`);
        if (ids.join() !== watchlist.get().join()) watchlist.set(ids);
      }
      setState((old) => (next.symbol || !old ? next : { ...old, status: next.status, position: null }));
    };
    window.addEventListener("message", onMessage);
    if (window.parent !== window) window.parent.postMessage({ type: "ready" }, COINGLASS);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const coin = state?.symbol ? coinFor(state, byId) : undefined;
  return (
    <div ref={root} data-mini={mini || undefined} className="space-y-3">
      {install && !install.store && install.version !== manifest.version && (
        <p className="rounded bg-warn/15 p-2 text-sm text-warn">
          Eklentiyi son bir kez elle güncelle, sonra hep kendisi güncellenir.{" "}
          <a href="/eklenti" target="_blank" rel="noopener" className="underline">
            Güncelle
          </a>
        </p>
      )}
      {!state ? (
        <Message>CoinGlass’tan bilgi bekleniyor. Bu sayfa yalnızca eklentinin içinde çalışır.</Message>
      ) : state.status === "old" ? (
        <Message>
          Bu, CoinGlass’ın 31 Aralık 2026’da kapanacak eski grafiği. Eklenti yeni grafikte çalışır:{" "}
          <a href={`${COINGLASS}/legend`} target="_top" className="text-accent underline">
            CoinGlass Legend’ı aç
          </a>
        </Message>
      ) : coin ? (
        <CoinPart coin={coin} state={state} tf={timeframeFor(state.interval)} />
      ) : state.status === "unreadable" ? (
        <Message error>
          CoinGlass sayfası değişmiş, grafik okunamıyor. Eklentinin güncellenmesi gerekiyor; bunu bize haber ver. O zamana kadar
          coini sitede açıp risk hesaplayıcıyı kullanabilirsin.
        </Message>
      ) : state.status === "loading" || !list.length ? (
        <Message error={!!error}>{error ? `Coin listesi yüklenemedi: ${error} Yeniden deneniyor.` : "Yükleniyor…"}</Message>
      ) : (
        <Message>{state.symbol} için Binance’te USDT paritesi yok, hesap yapılamıyor.</Message>
      )}
    </div>
  );
}
