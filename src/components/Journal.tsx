"use client";

import { useState } from "react";
import { dateTime, price } from "@/lib/format";
import { ENOUGH, isDone, lessons, resultR, type Trade } from "@/lib/journal";
import { useStore } from "@/lib/store";
import type { Coin } from "@/lib/types";
import { closeTrade, journal, removeTrade } from "@/state/journal";
import { useTicker } from "@/state/market";
import { Info, Message, Panel } from "./ui";

const STATUS: Record<Trade["status"], [string, string]> = {
  waiting: ["Giriş bekliyor", "text-muted"],
  open: ["Açık", "text-accent"],
  target: ["Hedef", "text-up"],
  stop: ["Stop", "text-down"],
  manual: ["Elle kapandı", "text-ink"],
};

const showR = (r: number) => `${r > 0 ? "+" : ""}${r.toFixed(2)}R`;

function TradeRow({ trade: t }: { trade: Trade }) {
  const now = useTicker(t.coinId)?.price;
  const r = isDone(t) ? resultR(t) : t.status === "open" && now ? resultR(t, now) : null;
  return (
    <li className="border-t border-line px-3 py-2 text-sm">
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
          {t.status === "open" && (
            <button onClick={() => closeTrade(t.id)} className="chip">
              Kapattım
            </button>
          )}
          <button onClick={() => removeTrade(t.id)} aria-label={`${t.base} işlemini günlükten sil`} className="chip">
            Sil
          </button>
        </span>
      </div>
      <p className="num text-xs text-muted">
        {dateTime(t.added)} · Giriş {price(t.entry, t.decimals)} · Hedef {price(t.target, t.decimals)} · Stop{" "}
        {price(t.stop, t.decimals)}
      </p>
    </li>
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
            Grafikte Long veya Short pozisyon kutusu çiz, kutuyu seç ve “Günlüğe ekle”ye bas. Giriş fiyatı şu anki fiyata çok
            yakınsa işlem açık sayılır, değilse fiyatın girişe gelmesi beklenir.
          </p>
          <p>Site sonucu fiyattan kendisi izler. Kapalıyken geçen süreyi de sonradan tamamlar. Erken çıkarsan “Kapattım”a bas.</p>
          <p>
            Her işlemle birlikte o andaki yön puanı ve haber havası saklanır, hangi durumda kazandığın buradan çıkar. Site Binance
            hesabını görmez, işlem açmaz. Günlük yalnızca bu tarayıcıda durur.
          </p>
        </Info>
      }
    >
      {!list.length ? (
        <Message>
          Henüz işlem yok. Grafikte Long veya Short pozisyon çizip “Günlüğe ekle”ye bas; site sonucu izler ve işlemlerinden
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
