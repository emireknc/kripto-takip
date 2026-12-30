"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { coinFor, COINGLASS, parseInstall, parseState, timeframeFor, type ChartState, type Install } from "@/lib/extension";
import { price } from "@/lib/format";
import { language, say } from "@/lib/lang";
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
    <Panel title={say("Listem", "My list")} note={say("çıkarana kadar takipte", "followed until you remove them")}>
      {list.length ? (
        <ul className="flex flex-wrap gap-2 p-3">
          {list.map((base) => (
            <li key={base} className="flex items-center rounded bg-raised pl-3 text-sm font-semibold">
              {base}
              <button
                aria-label={say(`${base} listemden çıkar`, `Remove ${base} from my list`)}
                onClick={() => window.parent.postMessage({ type: "follow", base, on: false }, COINGLASS)}
                className="btn-icon"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Message>{say("Listen boş. Coini açıp sağdaki “Bu coini listeme ekle” düğmesine bas.", "Your list is empty. Open a coin and press “Add this coin to my list” at the right.")}</Message>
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
          <span className="text-xs text-muted">Binance {coin.market === "futures" ? say("vadeli", "futures") : "spot"}</span>
        </div>
      )}
      {state.symbol !== coin.id || state.exchange !== "Binance" ? (
        <p className="px-1 text-sm text-warn">
          {say(
            `CoinGlass’taki grafik ${state.exchange} ${state.symbol}. Buradaki hesap Binance ${coin.id} verisiyle yapılıyor, fiyatlar az da olsa farklı olabilir.`,
            `The CoinGlass chart shows ${state.exchange} ${state.symbol}. The figures here use Binance ${coin.id}, so prices can differ slightly.`,
          )}
        </p>
      ) : null}
      {far && <p className="px-1 text-sm text-warn">{say("Kutudaki fiyat şu anki fiyattan çok uzak. Doğru coin mi, kontrol et.", "The price in the box is very far from the current price. Check that it is the right coin.")}</p>}
      {!mini && (
        <p className="px-1 text-sm text-muted">
          {state.status === "unreadable"
            ? say("CoinGlass sayfası değişmiş, çizim okunamıyor. Fiyatları elle girebilirsin; bunu bize haber ver.", "The CoinGlass page has changed and the drawing cannot be read. You can type the prices; please tell us.")
            : position
              ? say("Kutundaki fiyatlar aşağıya yazıldı. Kutuyu oynatırsan burası da değişir.", "The prices of your box are filled in below. Move the box and they follow.")
              : say("Grafikte Long veya Short kutusu çiz, fiyatlar kendiliğinden gelsin. Elle de yazabilirsin.", "Draw a Long or Short box on the chart and its prices appear here. You can also type them.")}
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
      {!mini && error && !data && <Message error>{say("Likidasyon bölgeleri yüklenemedi", "The liquidation zones could not be loaded")}: {error} {say("Yeniden deneniyor.", "Trying again.")}</Message>}
      {!mini && <ZonesPanel coin={coin} bins={bins} current={current ?? data?.price ?? 0} />}
      <RiskPanel key={coin.id} coin={coin} tf={tf} current={current} drawn={drawn} onFull={mini ? openFull : undefined} />
      {!mini && (
        <>
          <LearnPanel framed key={`${coin.id}-${tf}`} coin={coin} tf={tf} />
          <JournalPanel coin={coin} />
          <button onClick={() => window.parent.postMessage({ type: "learn" }, COINGLASS)} className="btn w-full bg-accent/20 text-accent">
            {say("Eğitime tekrar bak", "See the guide again")}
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
  const lang = useStore(language);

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
  }, [mini, lang]);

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
      language.set(next.lang);
      document.documentElement.lang = next.lang;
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
    <div key={lang} ref={root} data-mini={mini || undefined} className="space-y-3">
      {install && !install.store && install.version !== manifest.version && (
        <p className="rounded bg-warn/15 p-2 text-sm text-warn">
          {say("Eklentiyi son bir kez elle güncelle, sonra hep kendisi güncellenir.", "Update the extension by hand one last time; after that it updates itself.")}{" "}
          <a href="/eklenti" target="_blank" rel="noopener" className="underline">
            {say("Güncelle", "Update")}
          </a>
        </p>
      )}
      {!state ? (
        <Message>{say("CoinGlass’tan bilgi bekleniyor. Bu sayfa yalnızca eklentinin içinde çalışır.", "Waiting for CoinGlass. This page only works inside the extension.")}</Message>
      ) : state.status === "old" ? (
        <Message>
          {say("Bu, CoinGlass’ın 31 Aralık 2026’da kapanacak eski grafiği. Eklenti yeni grafikte çalışır:", "This is CoinGlass’s old chart, which closes on 31 December 2026. The extension works on the new one:")}{" "}
          <a href={`${COINGLASS}/legend`} target="_top" className="text-accent underline">
            {say("CoinGlass Legend’ı aç", "Open CoinGlass Legend")}
          </a>
        </Message>
      ) : coin ? (
        <CoinPart coin={coin} state={state} tf={timeframeFor(state.interval)} />
      ) : state.status === "unreadable" ? (
        <Message error>
          {say("CoinGlass sayfası değişmiş, grafik okunamıyor. Eklentinin güncellenmesi gerekiyor; bunu bize haber ver. O zamana kadar coini sitede açıp risk hesaplayıcıyı kullanabilirsin.", "The CoinGlass page has changed and the chart cannot be read. The extension needs an update; please tell us. Until then you can open the coin on our site and use the risk calculator there.")}
        </Message>
      ) : state.status === "loading" || !list.length ? (
        <Message error={!!error}>{error ? say(`Coin listesi yüklenemedi: ${error} Yeniden deneniyor.`, `The coin list could not be loaded: ${error} Trying again.`) : say("Yükleniyor…", "Loading…")}</Message>
      ) : (
        <Message>{say(`${state.symbol} için Binance’te USDT paritesi yok, hesap yapılamıyor.`, `${state.symbol} has no USDT pair on Binance, so nothing can be calculated.`)}</Message>
      )}
    </div>
  );
}
