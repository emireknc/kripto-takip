"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { percent, price, usd } from "@/lib/format";
import { useStore } from "@/lib/store";
import { habit, suggest } from "@/lib/suggest";
import { analyses, analysisKey, track } from "@/state/analyses";
import { coins, getTicker, tickerVersion, useTicker } from "@/state/market";
import { visits, watchlist } from "@/state/settings";
import { WatchButton } from "./Search";
import { DirectionBadge, Info, Message, Panel, useNow } from "./ui";

const TF = "1h";
/** Busiest coins checked. More would cost too many Binance requests. */
const CHECKED = 20;
const STABLE = new Set(["USDC", "FDUSD", "TUSD", "USDE", "USD1", "RLUSD", "DAI"]);

function Row({ id, score, direction }: { id: string; score: number; direction: "long" | "short" | "neutral" }) {
  const coin = useStore(coins).byId.get(id);
  const t = useTicker(id);
  if (!coin) return null;
  return (
    <li className="flex items-center border-b border-line last:border-0 hover:bg-raised/50">
      <Link
        href={`/coin/${encodeURIComponent(id)}`}
        className="flex min-h-12 min-w-0 flex-1 flex-wrap items-center gap-x-3 px-3 py-1 text-sm"
      >
        <span className="w-20 truncate font-semibold">{coin.base}</span>
        <DirectionBadge direction={direction} score={score} />
        {t && (
          <span className="num text-muted">
            {price(t.price, coin.decimals)} <span className={t.change >= 0 ? "text-up" : "text-down"}>{percent(t.change)}</span>
            <span className="max-sm:hidden"> · 24 sa hacim {usd(t.volume)}</span>
          </span>
        )}
      </Link>
      <WatchButton id={id} base={coin.base} />
    </li>
  );
}

export function Suggestions() {
  const { list } = useStore(coins);
  const ready = useStore(tickerVersion) > 0 && list.length > 0;
  const watched = useStore(watchlist);
  const seen = useStore(visits);
  const results = useStore(analyses);
  const now = useNow();

  // Fixed for the visit: re-ranking by volume every second would reload analyses.
  const checked = useMemo(
    () =>
      ready
        ? list
            .filter((c) => c.market === "futures" && !c.tradfi && !STABLE.has(c.base))
            .sort((a, b) => (getTicker(b.id)?.volume ?? 0) - (getTicker(a.id)?.volume ?? 0))
            .slice(0, CHECKED)
            .map((c) => c.id)
        : [],
    [ready, list],
  );
  const done = checked.filter((id) => results[analysisKey(id, TF)]).length;
  // The watchlist comes first; then two coins at a time, so results appear one by one.
  const watchlistReady = watched.every((id) => results[analysisKey(id, "15m")]);
  const started = watchlistReady || done > 0 ? Math.min(checked.length, done + 2) : 0;
  useEffect(() => {
    const stops = checked.slice(0, started).map((id) => track(analysisKey(id, TF)));
    return () => stops.forEach((s) => s());
  }, [checked, started]);

  const side = habit(seen, now);
  const items = suggest(
    checked
      .filter((id) => !watched.includes(id))
      .flatMap((id) => {
        const s = results[analysisKey(id, TF)]?.data?.score;
        return s ? [{ id, score: s.total, direction: s.direction }] : [];
      }),
    side,
  );

  return (
    <Panel
      title="Bunlar da ilgini çekebilir"
      note={`${TF}, saatlik güncellenir`}
      action={
        <Info label="Bu liste nasıl oluşuyor?">
          <p>Hacmi en yüksek {CHECKED} vadeli coin içinden, takip listende olmayan ve yön puanı en güçlü olanlar seçilir.</p>
          <p>Son 7 günde bu sitede çoğunlukla long veya short ağırlıklı coinlere baktıysan liste o yöne göre süzülür.</p>
          <p>Site Binance hesabını ve işlemlerini görmez. Baktığın coinler yalnızca bu tarayıcıda saklanır.</p>
        </Info>
      }
    >
      <p className="border-b border-line px-3 py-2 text-xs text-muted">
        {side
          ? `Son günlerde çoğunlukla ${side} ağırlıklı coinlere baktın. Bunlar aynı yönde öne çıkıyor.`
          : "Hacmi yüksek ve yön puanı güçlü coinler."}{" "}
        İşlem önerisi değildir.
      </p>
      {items.length > 0 && done < checked.length && (
        <p role="status" className="px-3 pt-2 text-xs text-muted">
          İnceleniyor: {done}/{checked.length}
        </p>
      )}
      {items.length ? (
        <ul>
          {items.map((c) => (
            <Row key={c.id} {...c} />
          ))}
        </ul>
      ) : (
        <Message>{!checked.length || done < checked.length ? "Coinler inceleniyor…" : "Şu an öne çıkan coin yok."}</Message>
      )}
    </Panel>
  );
}
