"use client";

import Link from "next/link";
import { percent, price, usd } from "@/lib/format";
import { useStore } from "@/lib/store";
import { habit, suggest } from "@/lib/suggest";
import { analyses, analysisKey } from "@/state/analyses";
import { BUSIEST_TF, CHECKED, useBusiest } from "@/state/busiest";
import { coins, useTicker } from "@/state/market";
import { visits, watchlist } from "@/state/settings";
import { WatchButton } from "./Search";
import { DirectionBadge, Info, Message, Panel, useNow } from "./ui";

const TF = BUSIEST_TF;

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
  const watched = useStore(watchlist);
  const seen = useStore(visits);
  const results = useStore(analyses);
  const now = useNow();

  const { checked, done } = useBusiest();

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
