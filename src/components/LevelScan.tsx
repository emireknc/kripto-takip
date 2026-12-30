"use client";

import Link from "next/link";
import { SCAN } from "@/config/analysis";
import { price } from "@/lib/format";
import { COINGLASS } from "@/lib/extension";
import { atLevel, nearLevel, rankSpots, wantOf, WANTS, type Spot, type Want } from "@/lib/scan";
import { useStore } from "@/lib/store";
import { analyses, analysisKey } from "@/state/analyses";
import { BUSIEST_TF, CHECKED, useBusiest } from "@/state/busiest";
import { coins, useTicker } from "@/state/market";
import { WatchButton } from "./Search";
import { Info, Message, Panel } from "./ui";

const WANT_LABEL: Record<Want, string> = {
  toSupport: "Desteğe yaklaşan",
  toResistance: "Dirence yaklaşan",
  support: "Destekte",
  resistance: "Dirençte",
};

function Row({ spot: { id, side, zone, agrees, coming }, framed }: { spot: Spot; framed?: boolean }) {
  const coin = useStore(coins).byId.get(id);
  const now = useTicker(id)?.price;
  if (!coin) return null;
  const long = side === "long";
  const broken = now !== undefined && (long ? now < zone.low : now > zone.high);
  const label = coming ? (long ? "Desteğe yaklaşıyor" : "Dirence yaklaşıyor") : long ? "Destekte, long tarafı" : "Dirençte, short tarafı";
  const rowClass = "block w-full min-w-0 flex-1 cursor-pointer px-3 py-2 text-left text-sm";
  const content = (
    <>
      <span className="flex flex-wrap items-baseline gap-x-3">
        <strong>{coin.base}</strong>
        <span className={long ? "text-up" : "text-down"}>{label}</span>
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
    </>
  );
  return (
    <li className="flex items-center border-b border-line last:border-0 hover:bg-raised/50">
      {framed ? (
        // Opens in the CoinGlass chart itself.
        <button onClick={() => window.parent.postMessage({ type: "coin", symbol: id, base: coin.base }, COINGLASS)} className={rowClass}>
          {content}
        </button>
      ) : (
        <Link href={`/coin/${encodeURIComponent(id)}`} className={rowClass}>
          {content}
        </Link>
      )}
      {!framed && <WatchButton id={id} base={coin.base} />}
    </li>
  );
}

/**
 * Busy coins whose price stands at an often-touched support or resistance, or is on its way to one.
 * `wants`: inside the extension, only what the visitor chose there.
 */
export function LevelScan({ wants }: { wants?: Want[] }) {
  const framed = !!wants;
  const { checked, done } = useBusiest();
  const results = useStore(analyses);
  const spots = rankSpots(
    checked.flatMap((id) => {
      const data = results[analysisKey(id, BUSIEST_TF)]?.data;
      const seen = data && { ...data, direction: data.score.direction };
      return (seen && (atLevel(id, seen) ?? nearLevel(id, seen))) ?? [];
    }),
  ).filter((s) => !wants || wants.includes(wantOf(s)));
  const busy = !checked.length || done < checked.length;
  return (
    <Panel
      title={framed ? "Sana önerilen coinler" : "Destek ve dirençteki coinler"}
      note={`${BUSIEST_TF}, tahmini`}
      action={
        <Info label="Coinler nasıl seçiliyor?">
          <p>
            Hacmi en yüksek {CHECKED} vadeli coine bakılır. Fiyatın en az {SCAN.minTouches} kez döndüğü bir bölgeye, son saatlik
            kapanışta yarım mum boyundan (ATR) yakın olanlar destekte ya da dirençte sayılır. Bir buçuk mum boyundan yakın olup son {SCAN.lookback} mumda oraya
            doğru gidenler yaklaşıyor diye yazılır. Yön puanı da aynı yönü gösterenler üstte.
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
      {wants && (
        <div className="flex flex-wrap gap-1 border-b border-line px-3 py-2" role="group" aria-label="Hangi coinler önerilsin?">
          {WANTS.map((w) => (
            <button
              key={w}
              aria-pressed={wants.includes(w)}
              onClick={() =>
                window.parent.postMessage({ type: "wants", wants: WANTS.filter((x) => (x === w ? !wants.includes(w) : wants.includes(x))) }, COINGLASS)
              }
              className="chip"
            >
              {wants.includes(w) ? "✓ " : ""}
              {WANT_LABEL[w]}
            </button>
          ))}
        </div>
      )}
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
        <Message>{busy ? "Coinler inceleniyor…" : wants && !wants.length ? "Yukarıdan ne görmek istediğini seç." : "Şu an buna uyan coin yok."}</Message>
      )}
    </Panel>
  );
}
