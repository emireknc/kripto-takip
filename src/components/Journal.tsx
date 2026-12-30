"use client";

import { useEffect, useState } from "react";
import { dateTime, pct, price } from "@/lib/format";
import { ENOUGH, isDone, lessons, resultR, toCsv, UUID, wrongExit, type Trade } from "@/lib/journal";
import { say } from "@/lib/lang";
import { useStore } from "@/lib/store";
import type { Coin } from "@/lib/types";
import { closeTrade, connectJournal, journal, journalCode, removeTrade, syncFailed } from "@/state/journal";
import { useTicker } from "@/state/market";
import { tradeRow } from "./SavedTrade";
import { Info, Message, Panel } from "./ui";

const STATUS: Record<Trade["status"], [tone: string, tr: string, en: string]> = {
  waiting: ["text-muted", "Giriş bekliyor", "Waiting for the entry"],
  open: ["text-accent", "Açık", "Open"],
  target: ["text-up", "Hedef", "Target"],
  stop: ["text-down", "Stop", "Stop"],
  liquidated: ["text-down", "Likide oldu (tahmini)", "Liquidated (estimate)"],
  manual: ["text-ink", "Elle kapandı", "Closed by hand"],
};

const showR = (r: number) => `${r > 0 ? "+" : ""}${r.toFixed(2)}R`;

/** Asks for the price the position was really closed at. */
function ExitForm({ trade: t, now, onDone }: { trade: Trade; now?: number; onDone: () => void }) {
  const [exit, setExit] = useState(() => (t.exit ?? now)?.toFixed(t.decimals) ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const wrong = wrongExit(t.entry, +exit);
        setError(wrong);
        if (wrong) return;
        closeTrade(t.id, +exit);
        onDone();
      }}
      className="my-1 rounded border border-line p-2"
    >
      <label className="block">
        <span className="text-xs text-muted">{say("Gerçekte kaçtan çıktın?", "At what price did you really exit?")}</span>
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          autoFocus
          value={exit}
          onChange={(e) => {
            setExit(e.target.value);
            setError(null);
          }}
          className="field num mt-0.5 text-base sm:text-sm"
        />
      </label>
      {error && (
        <p role="alert" className="mt-1 text-warn">
          {error}
        </p>
      )}
      <div className="-ml-2.5 mt-1 flex">
        <button className="chip text-accent">{say("Kaydet", "Save")}</button>
        <button type="button" onClick={onDone} className="chip">
          {say("Vazgeç", "Cancel")}
        </button>
      </div>
    </form>
  );
}

function TradeRow({ trade: t }: { trade: Trade }) {
  const now = useTicker(t.coinId)?.price;
  const [tone, ...status] = STATUS[t.status];
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const r = isDone(t) ? resultR(t) : t.status === "open" && now ? resultR(t, now) : null;
  return (
    <li id={tradeRow(t.id)} className="border-t border-line px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-3">
        <strong>{t.base}</strong>
        <span className={t.side === "long" ? "text-up" : "text-down"}>{t.side === "long" ? "Long" : "Short"}</span>
        <span className={`text-xs ${tone}`}>{say(...status)}</span>
        {r !== null && (
          <span className={`num ${r >= 0 ? "text-up" : "text-down"}`}>
            {showR(r)}
            {!isDone(t) && <span className="text-xs text-muted"> {say("şu an", "now")}</span>}
          </span>
        )}
        <span className="ml-auto flex">
          {t.status !== "waiting" && (
            <button onClick={() => setAsking(!asking)} aria-expanded={asking} className="chip">
              {t.status === "open" ? say("Kapattım", "I closed it") : say("Düzelt", "Correct")}
            </button>
          )}
          <button onClick={() => setDeleting(!deleting)} aria-expanded={deleting} aria-label={say(`${t.base} işlemini günlükten sil`, `Delete the ${t.base} trade from the journal`)} className="chip">
            {say("Sil", "Delete")}
          </button>
        </span>
      </div>
      {deleting && (
        <div role="alert" className="my-1 rounded border border-down/40 bg-down/10 p-2">
          <p>{say("Bu işlem günlükten silinsin mi? İstatistiklerinden de çıkar, geri gelmez.", "Delete this trade from the journal? It also leaves your statistics and cannot be brought back.")}</p>
          <div className="-mb-1 -ml-2.5 mt-1 flex">
            <button onClick={() => removeTrade(t.id)} className="chip text-down">
              {say("Evet, sil", "Yes, delete")}
            </button>
            <button autoFocus onClick={() => setDeleting(false)} className="chip">
              {say("Vazgeç", "Cancel")}
            </button>
          </div>
        </div>
      )}
      {asking && <ExitForm trade={t} now={now} onDone={() => setAsking(false)} />}
      <p className="num text-xs text-muted">
        {dateTime(t.added)} · {say("Giriş", "Entry")} {price(t.entry, t.decimals)} · {say("Hedef", "Target")} {price(t.target, t.decimals)} · Stop{" "}
        {price(t.stop, t.decimals)}
        {t.liquidation && ` · ${say("Likidasyon", "Liquidation")} ${price(t.liquidation, t.decimals)} (${say("tahmini", "estimate")})`}
        {isDone(t) && t.exit && ` · ${say("Çıkış", "Exit")} ${price(t.exit, t.decimals)}`}
      </p>
    </li>
  );
}

const LINK = "#gunluk=";

/** Connects this browser to the journal of the extension, after asking. */
function JournalLink() {
  const code = useStore(journalCode);
  const failed = useStore(syncFailed);
  const [offered, setOffered] = useState<string | null>(null);
  const [framed, setFramed] = useState(false);
  useEffect(() => {
    // Known only in the browser, so read after the first render.
    const read = () => {
      setFramed(window.parent !== window);
      const found = location.hash.startsWith(LINK) ? location.hash.slice(LINK.length).toLowerCase() : "";
      if (UUID.test(found) && found !== journalCode.get()) setOffered(found);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const answer = (yes: boolean) => {
    if (yes) connectJournal(offered);
    setOffered(null);
    history.replaceState(null, "", location.pathname);
  };
  if (offered)
    return (
      <div className="border-b border-line p-3 text-sm">
        <p>
          {say("Bu bağlantı eklentideki günlüğü burada da açar. Bu tarayıcıdaki işlemler de o günlüğe eklenir ve sunucuda saklanır. Linki kendi eklentinden açmadıysan bağlama.", "This link opens the extension’s journal here as well. The trades in this browser are added to that journal and stored on the server. Do not connect if you did not open the link from your own extension.")}
        </p>
        <button onClick={() => answer(true)} className="chip text-accent">
          {say("Bağla", "Connect")}
        </button>
        <button onClick={() => answer(false)} className="chip">
          {say("Vazgeç", "Cancel")}
        </button>
      </div>
    );
  if (!code) return null;
  return (
    <div className="border-b border-line px-3 py-2 text-xs text-muted">
      {failed && (
        <p role="status" className="text-warn">
          {say("Günlük sunucuya kaydedilemedi, bu tarayıcıda duruyor. Yeniden deneniyor.", "The journal could not be saved on the server; it is kept in this browser. Trying again.")}
        </p>
      )}
      {framed ? (
        <p>
          <a href={`/${LINK}${code}`} target="_blank" rel="noopener" className="text-accent underline">
            {say("Günlüğün tamamını sitede aç", "Open the whole journal on the site")}
          </a>{" "}
          {say("Bu linki paylaşma, açan herkes günlüğünü görür ve değiştirebilir.", "Do not share this link: anyone who opens it can see and change your journal.")}
        </p>
      ) : (
        <p>
          {say("Eklentideki günlüğe bağlı.", "Connected to the extension’s journal.")}{" "}
          <button onClick={() => connectJournal(null)} className="min-h-9 cursor-pointer text-accent hover:underline">
            {say("Bağlantıyı kes", "Disconnect")}
          </button>
        </p>
      )}
    </div>
  );
}

function download(trades: Trade[]) {
  const url = URL.createObjectURL(new Blob([toCsv(trades)], { type: "text/csv" }));
  Object.assign(document.createElement("a"), { href: url, download: "kripto-takip.csv" }).click();
  URL.revokeObjectURL(url);
}

/** Trades for one coin, or all of them with what they have in common. */
export function JournalPanel({ coin }: { coin?: Coin }) {
  const all = useStore(journal);
  const [more, setMore] = useState(false);
  const list = coin ? all.filter((t) => t.coinId === coin.id) : all;
  const learned = lessons(all);
  const done = learned.all?.trades ?? 0;
  const shown = more ? list : list.slice(0, 5);

  return (
    <Panel
      title={say("İşlem günlüğü", "Trade journal")}
      note={coin ? coin.base : say("senin işlemlerin", "your trades")}
      action={
        <Info label={say("İşlem günlüğü nasıl çalışır?", "How does the journal work?")}>
          <p>
            {say("Risk hesaplayıcıya giriş, hedef ve stop yazıp “Günlüğe ekle”ye bas: o girişten işleme girmiş sayılırsın. Sitedeki grafikte Long veya Short kutusu çizip de ekleyebilirsin; o zaman giriş şu anki fiyata yakın değilse fiyatın oraya gelmesi beklenir.", "Fill in entry, target and stop in the risk calculator and press “Add to journal”: you then count as in from that entry. You can also add a Long or Short box from the site’s own chart; if its entry is not near the current price, the journal waits for the price to get there.")}
          </p>
          <p>{say("Site sonucu fiyattan kendisi izler. Kapalıyken geçen süreyi de sonradan tamamlar. Erken çıkarsan “Kapattım”a basıp çıkış fiyatını yaz. Yanlış bir sonucu “Düzelt” ile değiştirebilirsin. Likidasyon stoptan önce geliyorsa site onu izler.", "The site follows the result from the price by itself, also for the time it was closed. If you leave early, press “I closed it” and type the exit price. “Correct” changes a wrong result. If the liquidation comes before the stop, the site watches that.")}</p>
          <p>
            {say("Her işlemle birlikte o andaki yön puanı ve haber havası saklanır, hangi durumda kazandığın buradan çıkar. Site Binance hesabını görmez, işlem açmaz. Günlük yalnızca bu tarayıcıda durur; CoinGlass eklentisinde ya da ona bağlıyken sunucuda da saklanır ve sonuçlar site kapalıyken de izlenir.", "The direction score and news mood of that moment are kept with every trade, which shows when you tend to win. The site does not see your Binance account and places no orders. The journal stays in this browser; in the CoinGlass extension, or while connected to it, it is also stored on the server and followed while the site is closed.")}
          </p>
        </Info>
      }
    >
      <JournalLink />
      {!list.length ? (
        <Message>
          {say("Henüz işlem yok. Risk hesaplayıcıda giriş, hedef ve stop yazıp “Günlüğe ekle”ye bas; site sonucu izler ve işlemlerinden öğrenir.", "No trades yet. Fill in entry, target and stop in the risk calculator and press “Add to journal”; the site follows the result and learns from your trades.")}
        </Message>
      ) : (
        <>
          {learned.all && (
            <div className="p-3 text-sm">
              <p>
                {say(
                  `Tüm coinlerde ${done} sonuç: %${Math.round(learned.all.winRate * 100)} kazandı, işlem başına ortalama `,
                  `${done} results over all coins: ${Math.round(learned.all.winRate * 100)}% won, on average per trade `,
                )}
                <span className={`num ${learned.all.averageR >= 0 ? "text-up" : "text-down"}`}>
                  {showR(learned.all.averageR)}
                </span>
              </p>
              {learned.notes.map((n) => (
                <p key={n} className="mt-1">
                  {n}
                </p>
              ))}
              {done < ENOUGH.total && (
                <p className="mt-1 text-xs text-muted">
                  {say(
                    `Alışkanlıklarını yorumlamak için en az ${ENOUGH.total} sonuç gerekiyor, ${ENOUGH.total - done} kaldı.`,
                    `Your habits can be read from ${ENOUGH.total} results on; ${ENOUGH.total - done} to go.`,
                  )}
                </p>
              )}
              {!coin && done >= ENOUGH.total && (
                <table className="mt-2 w-full text-xs">
                  <tbody>
                    {learned.groups.map((g) => (
                      <tr key={g.label} className="border-t border-line">
                        <td className="py-1.5">{g.label}</td>
                        <td className="num text-right text-muted">{g.trades} {say("işlem", "trades")}</td>
                        <td className="num text-right">{pct(Math.round(g.winRate * 100))}</td>
                        <td className={`num text-right ${g.averageR >= 0 ? "text-up" : "text-down"}`}>{showR(g.averageR)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
          <ul>
            {shown.map((t) => (
              <TradeRow key={t.id} trade={t} />
            ))}
          </ul>
          <div className="flex flex-wrap p-1">
            {list.length > 5 && (
              <button onClick={() => setMore(!more)} className="chip text-accent">
                {more ? say("Daha az göster", "Show less") : say(`Hepsini göster (${list.length})`, `Show all (${list.length})`)}
              </button>
            )}
            <button onClick={() => download(list)} className="chip">
              {say("Excel için indir (CSV)", "Download (CSV)")}
            </button>
          </div>
        </>
      )}
    </Panel>
  );
}
