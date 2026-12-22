"use client";

import { SCORE_WEIGHTS } from "@/config/analysis";
import type { Analysis } from "@/lib/analysis";
import { dateTime, price } from "@/lib/format";
import { COMPONENT_NAMES } from "@/lib/score";
import { HIGHER, type Coin, type Timeframe } from "@/lib/types";
import type { AnalysisEntry } from "@/state/analyses";
import { DirectionBadge, Info, Message, Panel } from "./ui";

/** Bar growing left (short) or right (long) from the centre. */
function Contribution({ value, weight }: { value: number; weight: number }) {
  const width = weight ? (Math.abs(value) / weight) * 50 : 0;
  return (
    <div aria-hidden className="relative h-1.5 rounded bg-raised">
      <div
        className={`absolute inset-y-0 rounded ${value >= 0 ? "bg-up" : "bg-down"}`}
        style={value >= 0 ? { left: "50%", width: `${width}%` } : { right: "50%", width: `${width}%` }}
      />
      <div className="absolute -inset-y-0.5 left-1/2 w-px bg-muted" />
    </div>
  );
}

function InvalidationText({ data, coin }: { data: Analysis; coin: Coin }) {
  const { below, above } = data.invalidation;
  const f = (p: number) => <strong className="num text-ink">{price(p, coin.decimals)}</strong>;
  const d = data.score.direction;
  if (below === undefined && above === undefined)
    return (
      <>
        Yakında belirgin bir {d === "long" ? "destek" : d === "short" ? "direnç" : "destek veya direnç"} yok, geçersizlik seviyesi
        verilemiyor.
      </>
    );
  if (d === "long") return <>{f(below!)} altında kapanış bu long görünümünü geçersiz kılar.</>;
  if (d === "short") return <>{f(above!)} üstünde kapanış bu short görünümünü geçersiz kılar.</>;
  return (
    <>
      Nötr görünüm {below !== undefined && <>{f(below)} altında</>}
      {below !== undefined && above !== undefined && " veya "}
      {above !== undefined && <>{f(above)} üstünde</>} kapanışla bozulur.
    </>
  );
}

export function ScorePanel({ coin, tf, entry }: { coin: Coin; tf: Timeframe; entry: AnalysisEntry }) {
  const { data, error } = entry;
  const used = tf === "1m" ? "5m" : tf;
  return (
    <Panel
      title="Yön analizi"
      note={`${used}, üst zaman dilimi ${HIGHER[used]}`}
      action={
        <Info label="Yön puanı nasıl hesaplanır?">
          <p>Puan -100 ile +100 arasındadır. +30 ve üzeri “Long ağırlıklı”, -30 ve altı “Short ağırlıklı”, arası “Nötr”.</p>
          <p>Yalnızca kapanmış mumlar kullanılır. Eksik verinin ağırlığı diğer bileşenlere dağıtılır.</p>
          <p>Göstergelerin özetidir; fiyatın gideceği yönü bilmez.</p>
        </Info>
      }
    >
      {tf === "1m" && <Message>1m yalnızca grafik içindir. Aşağıdaki analiz 5m mumlarından hesaplandı.</Message>}
      {error && <Message error>Analiz güncellenemedi: {error} Yeniden deneniyor.</Message>}
      {!data ? (
        !error && <Message>Hesaplanıyor…</Message>
      ) : (
        <div className="space-y-3 p-3">
          <div className="flex items-center gap-3">
            <span className="num text-3xl font-bold">{data.score.total > 0 ? `+${data.score.total}` : data.score.total}</span>
            <DirectionBadge direction={data.score.direction} />
            <span className="ml-auto text-right text-xs text-muted">Son kapanış {dateTime(data.asOf + 1)}</span>
          </div>
          <p className="rounded bg-raised p-2 text-sm text-muted">
            <InvalidationText data={data} coin={coin} />
          </p>
          <ul className="space-y-2.5">
            {data.score.components.map((c) => (
              <li key={c.key}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">{COMPONENT_NAMES[c.key]}</span>
                  <span className="num whitespace-nowrap">
                    {c.contribution > 0 ? "+" : ""}
                    {(Math.round(c.contribution * 10) / 10 || 0).toFixed(1)}
                    <span className="text-muted"> / {c.weight.toFixed(0)}</span>
                  </span>
                </div>
                <Contribution value={c.contribution} weight={c.weight} />
                <p className="mt-1 text-xs text-muted">{c.reason}</p>
              </li>
            ))}
          </ul>
          {data.score.missing.length > 0 && (
            <p className="text-xs text-warn">
              Eksik veri: {data.score.missing.map((k) => `${COMPONENT_NAMES[k]} (${SCORE_WEIGHTS[k]})`).join(", ")}. Ağırlıkları
              diğer bileşenlere dağıtıldı.
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}

export function LevelsPanel({ data, coin }: { data?: Analysis; coin: Coin }) {
  const last = data?.price ?? 0;
  const rows = data
    ? [
        ...data.levels.resistances.map((z, i) => ({ z, name: `Direnç ${i + 1}`, tone: "text-down" })),
        ...data.levels.supports.map((z, i) => ({ z, name: `Destek ${i + 1}`, tone: "text-up" })),
      ].sort((a, b) => b.z.mid - a.z.mid)
    : [];
  return (
    <Panel title="Destek ve direnç" note="1 en güçlü">
      {!data ? (
        <Message>Hesaplanıyor…</Message>
      ) : !rows.length ? (
        <Message>Bu zaman diliminde belirgin seviye bulunamadı.</Message>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th className="px-3 py-1.5 text-left font-normal">Seviye</th>
              <th className="px-2 text-right font-normal">Bölge</th>
              <th className="px-2 text-right font-normal">Uzaklık</th>
              <th className="px-3 text-right font-normal">Temas</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ z, name, tone }) => (
              <tr key={name} className="border-t border-line">
                <td className={`px-3 py-1.5 ${tone}`}>{name}</td>
                <td className="num px-2 text-right">
                  {price(z.low, coin.decimals)}
                  {z.high !== z.low && ` – ${price(z.high, coin.decimals)}`}
                </td>
                <td className="num px-2 text-right text-muted">{((z.mid / last - 1) * 100).toFixed(2)}%</td>
                <td className="num px-3 text-right">{z.touches}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
