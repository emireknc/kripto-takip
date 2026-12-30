"use client";

import Link from "next/link";
import { SCAN } from "@/config/analysis";
import { price } from "@/lib/format";
import { COINGLASS } from "@/lib/extension";
import { say } from "@/lib/lang";
import { atLevel, nearLevel, rankSpots, wantOf, WANTS, type Spot, type Want } from "@/lib/scan";
import { useStore } from "@/lib/store";
import { analyses, analysisKey } from "@/state/analyses";
import { BUSIEST_TF, CHECKED, useBusiest } from "@/state/busiest";
import { coins, useTicker } from "@/state/market";
import { WatchButton } from "./Search";
import { Info, Message, Panel } from "./ui";

const WANT_LABEL: Record<Want, [string, string]> = {
  toSupport: ["Desteğe yaklaşan", "Nearing support"],
  toResistance: ["Dirence yaklaşan", "Nearing resistance"],
  support: ["Destekte", "At support"],
  resistance: ["Dirençte", "At resistance"],
};

function Row({ spot: { id, side, zone, agrees, coming }, framed }: { spot: Spot; framed?: boolean }) {
  const coin = useStore(coins).byId.get(id);
  const now = useTicker(id)?.price;
  if (!coin) return null;
  const long = side === "long";
  const broken = now !== undefined && (long ? now < zone.low : now > zone.high);
  const label = coming ? (long ? say("Desteğe yaklaşıyor", "nearing support") : say("Dirence yaklaşıyor", "nearing resistance")) : long ? say("Destekte, long tarafı", "at support, long side") : say("Dirençte, short tarafı", "at resistance, short side");
  const rowClass = "block w-full min-w-0 flex-1 cursor-pointer px-3 py-2 text-left text-sm";
  const content = (
    <>
      <span className="flex flex-wrap items-baseline gap-x-3">
        <strong>{coin.base}</strong>
        <span className={long ? "text-up" : "text-down"}>{label}</span>
        {broken ? (
          <span className="text-xs text-warn">{say("bölge şu an kırılmış", "the zone is broken now")}</span>
        ) : (
          agrees && <span className="text-xs text-accent">{say("yön puanı da aynı yönde", "direction score agrees")}</span>
        )}
      </span>
      <span className="num block text-xs text-muted">
        {long ? say("Destek", "Support") : say("Direnç", "Resistance")} {price(zone.low, coin.decimals)}
        {zone.high > zone.low && ` – ${price(zone.high, coin.decimals)}`} · {say(`${zone.touches} kez dokunuldu`, `touched ${zone.touches} times`)}
        {now !== undefined && ` · ${say("şu an", "now")} ${price(now, coin.decimals)}`}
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
      title={framed ? say("Sana önerilen coinler", "Coins suggested to you") : say("Destek ve dirençteki coinler", "Coins at support and resistance")}
      note={`${BUSIEST_TF}, ${say("tahmini", "estimate")}`}
      action={
        <Info label={say("Coinler nasıl seçiliyor?", "How are the coins chosen?")}>
          <p>
            {say(
              `Hacmi en yüksek ${CHECKED} vadeli coine bakılır. Fiyatın en az ${SCAN.minTouches} kez döndüğü bir bölgeye, son saatlik kapanışta yarım mum boyundan (ATR) yakın olanlar destekte ya da dirençte sayılır. Bir buçuk mum boyundan yakın olup son ${SCAN.lookback} mumda oraya doğru gidenler yaklaşıyor diye yazılır. Yön puanı da aynı yönü gösterenler üstte.`,
              `The ${CHECKED} futures coins with the most volume are checked. A coin counts as at support or resistance when its last hourly close is within half a candle (ATR) of a zone where the price turned at least ${SCAN.minTouches} times. Within one and a half candles, and moving that way over the last ${SCAN.lookback} candles, it is nearing. Coins whose direction score agrees come first.`,
            )}
          </p>
          <p>
            {say("Bölgeden dönüş garanti değildir. 6 coinin 525 gününde fiyat 100 denemede 50 kez bölgeden döndü, 50 kez bölgeyi kırdı. Bu liste nereye bakacağını söyler, kazanacağını söylemez.", "A bounce is not certain. Over 525 days of 6 coins the price turned at the zone 50 times out of 100 and broke it 50 times. This list says where to look, not that you will win.")}
          </p>
        </Info>
      }
    >
      <p className="border-b border-line px-3 py-2 text-xs text-muted">
        {say("Geçmişte dönüş ve kırılma yarı yarıyaydı. Girmeden önce stopunu belirle, işlem önerisi değildir.", "In the past, bounces and breaks were half and half. Set your stop before you enter; this is not trading advice.")}
      </p>
      {wants && (
        <div className="flex flex-wrap gap-1 border-b border-line px-3 py-2" role="group" aria-label={say("Hangi coinler önerilsin?", "Which coins to suggest?")}>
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
              {say(...WANT_LABEL[w])}
            </button>
          ))}
        </div>
      )}
      {busy && checked.length > 0 && (
        <p role="status" className="px-3 pt-2 text-xs text-muted">
          {say("İnceleniyor", "Checking")}: {done}/{checked.length}
        </p>
      )}
      {spots.length ? (
        <ul>
          {spots.map((s) => (
            <Row key={s.id} spot={s} framed={framed} />
          ))}
        </ul>
      ) : (
        <Message>{busy ? say("Coinler inceleniyor…", "Checking the coins…") : wants && !wants.length ? say("Yukarıdan ne görmek istediğini seç.", "Choose above what you want to see.") : say("Şu an buna uyan coin yok.", "No coin fits this right now.")}</Message>
      )}
    </Panel>
  );
}
