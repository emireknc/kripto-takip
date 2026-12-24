"use client";

import Link from "next/link";
import { SCAN } from "@/config/analysis";
import { price } from "@/lib/format";
import { atLevel, rankSpots, type Spot } from "@/lib/scan";
import { useStore } from "@/lib/store";
import { analyses, analysisKey } from "@/state/analyses";
import { BUSIEST_TF, CHECKED, useBusiest } from "@/state/busiest";
import { coins, useTicker } from "@/state/market";
import { WatchButton } from "./Search";
import { Info, Message, Panel } from "./ui";

function Row({ spot: { id, side, zone, agrees }, framed }: { spot: Spot; framed?: boolean }) {
  const coin = useStore(coins).byId.get(id);
  const now = useTicker(id)?.price;
  if (!coin) return null;
  const long = side === "long";
  const broken = now !== undefined && (long ? now < zone.low : now > zone.high);
  return (
    <li className="flex items-center border-b border-line last:border-0 hover:bg-raised/50">
      <Link
        href={`/coin/${encodeURIComponent(id)}`}
        target={framed ? "_blank" : undefined}
        className="min-w-0 flex-1 px-3 py-2 text-sm"
      >
        <span className="flex flex-wrap items-baseline gap-x-3">
          <strong>{coin.base}</strong>
          <span className={long ? "text-up" : "text-down"}>{long ? "Destekte, long tarafı" : "Dirençte, short tarafı"}</span>
          {broken ? (
            <span className="text-xs text-warn">bölge şu an kırılmış</span>
          ) : (
            agrees && <span className="text-xs text-accent">yön puanı da aynı yönde</span>
          )}
        </span>
        <span className="num block text-xs text-muted">
          {long ? "Destek" : "Direnç"} {price(zone.low, coin.decimals)}
          {zone.high > zone.low && ` – ${price(zone.high, coin.decimals)}`} · {zone.touches} kez dokunuldu
          {now !== undefined && ` · şu an ${price(now, coin.decimals)}`}
        </span>
      </Link>
      {!framed && <WatchButton id={id} base={coin.base} />}
    </li>
  );
}

/** Busy coins whose price stands at an often-touched support or resistance. `framed`: inside the extension. */
export function LevelScan({ framed }: { framed?: boolean }) {
  const { checked, done } = useBusiest();
  const results = useStore(analyses);
  const spots = rankSpots(
    checked.flatMap((id) => {
      const data = results[analysisKey(id, BUSIEST_TF)]?.data;
      return (data && atLevel(id, { ...data, direction: data.score.direction })) ?? [];
    }),
  );
  const busy = !checked.length || done < checked.length;
  return (
    <Panel
      title="Destek ve dirençteki coinler"
      note={`${BUSIEST_TF}, tahmini`}
      action={
        <Info label="Coinler nasıl seçiliyor?">
          <p>
            Hacmi en yüksek {CHECKED} vadeli coine bakılır. Fiyatın en az {SCAN.minTouches} kez döndüğü bir bölgeye, son saatlik
            kapanışta yarım mum boyundan (ATR) yakın olanlar listelenir. Yön puanı da aynı yönü gösterenler üstte.
          </p>
          <p>
            Bölgeden dönüş garanti değildir. 6 coinin 525 gününde fiyat 100 denemede 50 kez bölgeden döndü, 50 kez bölgeyi kırdı.
            Bu liste nereye bakacağını söyler, kazanacağını söylemez.
          </p>
        </Info>
      }
    >
      <p className="border-b border-line px-3 py-2 text-xs text-muted">
        Geçmişte dönüş ve kırılma yarı yarıyaydı. Girmeden önce stopunu belirle, işlem önerisi değildir.
      </p>
      {busy && checked.length > 0 && (
        <p role="status" className="px-3 pt-2 text-xs text-muted">
          İnceleniyor: {done}/{checked.length}
        </p>
      )}
      {spots.length ? (
        <ul>
          {spots.map((s) => (
            <Row key={s.id} spot={s} framed={framed} />
          ))}
        </ul>
      ) : (
        <Message>{busy ? "Coinler inceleniyor…" : "Şu an güçlü bir destek ya da dirençte duran coin yok."}</Message>
      )}
    </Panel>
  );
}
