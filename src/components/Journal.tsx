"use client";

import { useEffect, useState } from "react";
import { dateTime, price } from "@/lib/format";
import { ENOUGH, isDone, lessons, resultR, UUID, wrongExit, type Trade } from "@/lib/journal";
import { useStore } from "@/lib/store";
import type { Coin } from "@/lib/types";
import { closeTrade, connectJournal, journal, journalCode, removeTrade, syncFailed } from "@/state/journal";
import { useTicker } from "@/state/market";
import { tradeRow } from "./SavedTrade";
import { Info, Message, Panel } from "./ui";

const STATUS: Record<Trade["status"], [string, string]> = {
  waiting: ["Giriş bekliyor", "text-muted"],
  open: ["Açık", "text-accent"],
  target: ["Hedef", "text-up"],
  stop: ["Stop", "text-down"],
  liquidated: ["Likide oldu (tahmini)", "text-down"],
  manual: ["Elle kapandı", "text-ink"],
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
        <span className="text-xs text-muted">Gerçekte kaçtan çıktın?</span>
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
        <button className="chip text-accent">Kaydet</button>
        <button type="button" onClick={onDone} className="chip">
          Vazgeç
        </button>
      </div>
    </form>
  );
}

function TradeRow({ trade: t }: { trade: Trade }) {
  const now = useTicker(t.coinId)?.price;
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const r = isDone(t) ? resultR(t) : t.status === "open" && now ? resultR(t, now) : null;
  return (
    <li id={tradeRow(t.id)} className="border-t border-line px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-3">
        <strong>{t.base}</strong>
        <span className={t.side === "long" ? "text-up" : "text-down"}>{t.side === "long" ? "Long" : "Short"}</span>
        <span className={`text-xs ${STATUS[t.status][1]}`}>{STATUS[t.status][0]}</span>
        {r !== null && (
          <span className={`num ${r >= 0 ? "text-up" : "text-down"}`}>
            {showR(r)}
            {!isDone(t) && <span className="text-xs text-muted"> şu an</span>}
          </span>
        )}
        <span className="ml-auto flex">
          {t.status !== "waiting" && (
            <button onClick={() => setAsking(!asking)} aria-expanded={asking} className="chip">
              {t.status === "open" ? "Kapattım" : "Düzelt"}
            </button>
          )}
          <button onClick={() => setDeleting(!deleting)} aria-expanded={deleting} aria-label={`${t.base} işlemini günlükten sil`} className="chip">
            Sil
          </button>
        </span>
      </div>
      {deleting && (
        <div role="alert" className="my-1 rounded border border-down/40 bg-down/10 p-2">
          <p>Bu işlem günlükten silinsin mi? İstatistiklerinden de çıkar, geri gelmez.</p>
          <div className="-mb-1 -ml-2.5 mt-1 flex">
            <button onClick={() => removeTrade(t.id)} className="chip text-down">
              Evet, sil
            </button>
            <button autoFocus onClick={() => setDeleting(false)} className="chip">
              Vazgeç
            </button>
          </div>
        </div>
      )}
      {asking && <ExitForm trade={t} now={now} onDone={() => setAsking(false)} />}
      <p className="num text-xs text-muted">
        {dateTime(t.added)} · Giriş {price(t.entry, t.decimals)} · Hedef {price(t.target, t.decimals)} · Stop{" "}
        {price(t.stop, t.decimals)}
        {t.liquidation && ` · Likidasyon ${price(t.liquidation, t.decimals)} (tahmini)`}
        {isDone(t) && t.exit && ` · Çıkış ${price(t.exit, t.decimals)}`}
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
          Bu bağlantı eklentideki günlüğü burada da açar. Bu tarayıcıdaki işlemler de o günlüğe eklenir ve sunucuda saklanır. Linki
          kendi eklentinden açmadıysan bağlama.
        </p>
        <button onClick={() => answer(true)} className="chip text-accent">
          Bağla
        </button>
        <button onClick={() => answer(false)} className="chip">
          Vazgeç
        </button>
      </div>
    );
  if (!code) return null;
  return (
    <div className="border-b border-line px-3 py-2 text-xs text-muted">
      {failed && (
        <p role="status" className="text-warn">
          Günlük sunucuya kaydedilemedi, bu tarayıcıda duruyor. Yeniden deneniyor.
        </p>
      )}
      {framed ? (
        <p>
          <a href={`/${LINK}${code}`} target="_blank" rel="noopener" className="text-accent underline">
            Günlüğün tamamını sitede aç
          </a>{" "}
          Bu linki paylaşma, açan herkes günlüğünü görür ve değiştirebilir.
        </p>
      ) : (
        <p>
          Eklentideki günlüğe bağlı.{" "}
          <button onClick={() => connectJournal(null)} className="min-h-9 cursor-pointer text-accent hover:underline">
            Bağlantıyı kes
          </button>
        </p>
      )}
    </div>
  );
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
      title="İşlem günlüğü"
      note={coin ? coin.base : "senin işlemlerin"}
      action={
        <Info label="İşlem günlüğü nasıl çalışır?">
          <p>
            Risk hesaplayıcıya giriş, hedef ve stop yazıp “Günlüğe ekle”ye bas: o girişten işleme girmiş sayılırsın. Sitedeki grafikte
            Long veya Short kutusu çizip de ekleyebilirsin; o zaman giriş şu anki fiyata yakın değilse fiyatın oraya gelmesi beklenir.
          </p>
          <p>Site sonucu fiyattan kendisi izler. Kapalıyken geçen süreyi de sonradan tamamlar. Erken çıkarsan “Kapattım”a basıp çıkış fiyatını yaz. Yanlış bir sonucu “Düzelt” ile değiştirebilirsin. Likidasyon stoptan önce geliyorsa site onu izler.</p>
          <p>
            Her işlemle birlikte o andaki yön puanı ve haber havası saklanır, hangi durumda kazandığın buradan çıkar. Site Binance
            hesabını görmez, işlem açmaz. Günlük yalnızca bu tarayıcıda durur; CoinGlass eklentisinde ya da ona bağlıyken sunucuda da
            saklanır ve sonuçlar site kapalıyken de izlenir.
          </p>
        </Info>
      }
    >
      <JournalLink />
      {!list.length ? (
        <Message>
          Henüz işlem yok. Risk hesaplayıcıda giriş, hedef ve stop yazıp “Günlüğe ekle”ye bas; site sonucu izler ve işlemlerinden
          öğrenir.
        </Message>
      ) : (
        <>
          {learned.all && (
            <div className="p-3 text-sm">
              <p>
                Tüm coinlerde {done} sonuç: %{Math.round(learned.all.winRate * 100)} kazandı, işlem başına ortalama{" "}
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
                  Alışkanlıklarını yorumlamak için en az {ENOUGH.total} sonuç gerekiyor, {ENOUGH.total - done} kaldı.
                </p>
              )}
              {!coin && done >= ENOUGH.total && (
                <table className="mt-2 w-full text-xs">
                  <tbody>
                    {learned.groups.map((g) => (
                      <tr key={g.label} className="border-t border-line">
                        <td className="py-1.5">{g.label}</td>
                        <td className="num text-right text-muted">{g.trades} işlem</td>
                        <td className="num text-right">%{Math.round(g.winRate * 100)}</td>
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
          {list.length > 5 && (
            <button onClick={() => setMore(!more)} className="chip m-1 text-accent">
              {more ? "Daha az göster" : `Hepsini göster (${list.length})`}
            </button>
          )}
        </>
      )}
    </Panel>
  );
}
