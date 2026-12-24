"use client";

import { LEARN } from "@/config/analysis";
import { duration } from "@/lib/drawings";
import { dateTime, price } from "@/lib/format";
import { ENOUGH_LIVE, estimateId, grade, held, verdict, type Estimate, type Grade } from "@/lib/scorecard";
import { INTERVAL_MS, TIMEFRAMES, type Coin } from "@/lib/types";
import { SERVER_RECORD } from "@/config/server";
import { useScorecard } from "@/state/scorecard";
import { Info, Message, Panel } from "./ui";

const share = (part: number, all: number) => `%${Math.round((part / all) * 100)}`;

const VERDICT = {
  good: "Fiyat aralıkları canlıda da söz verdiği kadar tutuyor.",
  narrow: "Fiyat aralıkları canlıda söz verdiğinden az tutuyor. Onlara daha az güven.",
  wide: "Fiyat aralıkları canlıda söz verdiğinden çok tutuyor, yani fazla geniş kalıyor.",
};

function Row({ label, g }: { label: string; g: Grade }) {
  return (
    <tr className="border-t border-line">
      <td className="py-1.5">{label}</td>
      <td className="num text-right">
        {g.held}/{g.results} <span className="text-muted">({share(g.held, g.results)})</span>
      </td>
      <td className="num text-right">
        {g.stops ? (
          <>
            {share(g.touched, g.stops)} <span className="text-muted">({share(g.expected, g.stops)})</span>
          </>
        ) : (
          "—"
        )}
      </td>
      <td className="num text-right">{g.calls ? `${g.right}/${g.calls}` : "—"}</td>
    </tr>
  );
}

function Finished({ e }: { e: Estimate }) {
  const ok = held(e);
  return (
    <li className="border-t border-line px-3 py-2 text-sm">
      <p className="flex flex-wrap gap-x-2">
        <strong>{e.base}</strong>
        <span className="text-muted">
          {e.tf}, {duration(e.candles * INTERVAL_MS[e.tf])} sonrası
        </span>
        <span className={`ml-auto ${ok ? "text-up" : "text-down"}`}>{ok ? "Aralık tuttu" : "Aralık aşıldı"}</span>
      </p>
      <p className="num text-xs text-muted">
        {dateTime(e.asOf)} tahmini: {price(e.low, e.decimals)} – {price(e.high, e.decimals)}. Gerçekleşen:{" "}
        {price(e.result!.price, e.decimals)}
      </p>
    </li>
  );
}

/** How the site's own estimates turned out, for one coin or for all of them. */
export function ScorecardPanel({ coin }: { coin?: Coin }) {
  const { list: all, loading, error } = useScorecard();
  const list = coin ? all.filter((e) => e.coinId === coin.id) : all;
  const done = list.filter((e) => e.result).sort((a, b) => b.due - a.due);
  const waiting = list.filter((e) => !e.result);
  const total = grade(done);
  const rows = TIMEFRAMES.map((tf) => ({ tf, g: grade(done.filter((e) => e.tf === tf)) })).filter((r) => r.g.results);
  const judged = verdict(total);
  return (
    <Panel
      title="Canlı karne"
      note={coin ? coin.base : "tüm coinler"}
      action={
        <Info label="Canlı karne nasıl çalışır?">
          <p>
            Site tahminlerini sonucu belli olmadan yazar ve sonradan değiştirmez. Süre dolunca Binance fiyatıyla kontrol eder.
            Aynı coin, grafik ve süre için önceki tahmin bitmeden yenisi yazılmaz.
          </p>
          <p>
            Aralık, fiyatın süre sonunda söylenen aralıkta olup olmadığıdır; {share(LEARN.coverage, 1)} tutmalı. Stop,{" "}
            {LEARN.stopAtr} ortalama mum boyu (ATR) uzaktaki long ve short stoplarına değme oranıdır; parantezdeki tahminimizdir,
            ikisi yakın olmalı. Yön, grafikteki tahmin çiziminin yönüdür; yazı tura da yaklaşık yarısını bilir.
          </p>
          <p>
            Sunucu {SERVER_RECORD.coins.map((c) => c.base).join(", ")} için {SERVER_RECORD.tf} tahminlerini 4 saatte bir kendisi
            yazar; site kapalıyken de çalışır ve herkes aynı sonucu görür. Diğer coin ve grafikler yalnızca site açıkken yazılır
            ve bu tarayıcıda durur.
          </p>
        </Info>
      }
    >
      {error && <Message error>Sunucudaki karne yüklenemedi, yalnızca bu tarayıcınınki görünüyor. Yeniden deneniyor.</Message>}
      {loading && !list.length ? (
        <Message>Yükleniyor…</Message>
      ) : !list.length ? (
        <Message>Henüz tahmin yazılmadı. Öğrenen öneriler hesaplanınca ilk tahminler buraya kaydedilir.</Message>
      ) : (
        <>
          <div className="space-y-2 p-3 text-sm">
            {total.results > 0 && (
              <table className="w-full">
                <thead className="text-xs text-muted">
                  <tr>
                    <th className="py-1 text-left font-normal">Grafik</th>
                    <th className="text-right font-normal">Aralık tuttu</th>
                    <th className="text-right font-normal">Stop (tahmin)</th>
                    <th className="text-right font-normal">Yön bildi</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <Row key={r.tf} label={r.tf} g={r.g} />
                  ))}
                  {rows.length > 1 && <Row label="Toplam" g={total} />}
                </tbody>
              </table>
            )}
            {judged ? (
              <p className={judged === "good" ? "text-up" : "text-warn"}>{VERDICT[judged]}</p>
            ) : (
              <p className="text-muted">
                Yorum için erken: {ENOUGH_LIVE.days} ayrı günden en az {ENOUGH_LIVE.results} sonuç gerekiyor. Şu an {total.days}{" "}
                günden {total.results} sonuç var.
              </p>
            )}
            {waiting.length > 0 && (
              <p className="text-muted">
                {waiting.length} tahmin süresinin dolmasını bekliyor. Sıradaki: {dateTime(Math.min(...waiting.map((e) => e.due)))}
                .
              </p>
            )}
          </div>
          <ul>
            {done.slice(0, 5).map((e) => (
              <Finished key={estimateId(e)} e={e} />
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
