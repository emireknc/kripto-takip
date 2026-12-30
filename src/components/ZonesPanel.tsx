"use client";

import { LIQUIDATION } from "@/config/analysis";
import { pct, price, usd } from "@/lib/format";
import { say } from "@/lib/lang";
import type { LiqBin } from "@/lib/liquidation";
import type { Coin } from "@/lib/types";
import { Info, Message, Panel } from "./ui";

export function ZonesPanel({ coin, bins, current }: { coin: Coin; bins: LiqBin[] | null | undefined; current: number }) {
  const top = (side: "long" | "short") =>
    [...(bins ?? [])]
      .filter((b) => b[side] > 0)
      .sort((a, b) => b[side] - a[side])
      .slice(0, 3)
      .sort((a, b) => b.low - a.low);
  const list = (side: "long" | "short", title: string, tone: string) => (
    <div>
      <h3 className={`mb-1 text-xs ${tone}`}>{title}</h3>
      {top(side).map((b) => (
        <p key={b.low} className="num flex justify-between gap-2 text-sm">
          <span>{price((b.low + b.high) / 2, coin.decimals)}</span>
          <span className="text-muted">{(((b.low + b.high) / 2 / current - 1) * 100).toFixed(1)}%</span>
          <span>~{usd(b[side])}</span>
        </p>
      ))}
      {!top(side).length && <p className="text-sm text-muted">{say("Yakında bölge yok.", "No zone nearby.")}</p>}
    </div>
  );
  const [above, below] = (["short", "long"] as const).map((side) => Math.max(0, ...(bins ?? []).map((b) => b[side])));
  // Price is said to be drawn to the densest zone: above means up.
  const pull = above === below ? null : above > below ? "long" : "short";
  return (
    <Panel
      title={say("Likidasyon bölgeleri", "Liquidation zones")}
      note={say("tahmini", "estimate")}
      action={
        <Info label={say("Tahmini bölgeler nasıl hesaplanır?", "How are the zones estimated?")}>
          <p>
            {say(
              "Binance gerçek likidasyon fiyatlarını yayınlamaz. Bu bölgeler bir varsayımdır.",
              "Binance does not publish real liquidation prices. These zones are an assumption.",
            )}
          </p>
          <p>
            {say(
              "Açık pozisyonun arttığı her mumda, ortalama fiyattan yeni long ve short açıldığı varsayılır.",
              "In every candle where open interest grew, new longs and shorts are assumed to have opened at the average price.",
            )}
          </p>
          <p>
            {say("Kaldıraç dağılımı", "Leverage used")}:{" "}
            {LIQUIDATION.leverages.map((l) => `${l.x}x ${pct(l.share * 100)}`).join(", ")}.{" "}
            {say("Bakım teminatı", "Maintenance margin")} {pct(LIQUIDATION.maintenanceRate * 100)}.
          </p>
          <p>
            {say(
              "Fiyatın sonradan geçtiği bölgeler silinir. Kapanan pozisyonlar ve eklenen teminat bilinmez.",
              "Zones the price has passed since are removed. Closed positions and added margin are unknown.",
            )}
          </p>
        </Info>
      }
    >
      {coin.market !== "futures" ? (
        <Message>
          {say(
            "Bu coinin bu sembolle vadeli piyasası yok, likidasyon bölgesi hesaplanamaz.",
            "This coin has no futures market under this symbol, so there are no liquidation zones.",
          )}
        </Message>
      ) : bins === undefined ? (
        <Message>{say("Hesaplanıyor…", "Calculating…")}</Message>
      ) : bins === null ? (
        <Message error>
          {say(
            "Açık pozisyon verisi alınamadı, bölgeler hesaplanamıyor.",
            "Open interest could not be loaded, so the zones cannot be calculated.",
          )}
        </Message>
      ) : !bins.length ? (
        <Message>
          {say(
            `Fiyatın %${LIQUIDATION.maxDistance * 100} yakınında geçilmemiş bölge kalmadı.`,
            `No untouched zone is left within ${LIQUIDATION.maxDistance * 100}% of the price.`,
          )}
        </Message>
      ) : (
        <div className="space-y-3 p-3">
          {list("short", say("Short likidasyonları (fiyatın üstünde)", "Short liquidations (above the price)"), "text-accent")}
          {list("long", say("Long likidasyonları (fiyatın altında)", "Long liquidations (below the price)"), "text-warn")}
          {pull && (
            <p className="text-sm">
              {say(
                `En yoğun bölge fiyatın ${pull === "long" ? "üstünde" : "altında"}, yönü: `,
                `The densest zone is ${pull === "long" ? "above" : "below"} the price, pointing `,
              )}
              <strong className={pull === "long" ? "text-up" : "text-down"}>{pull}</strong>
              {say(". Hafif bir işaret (tahmini). ", ". A weak sign (estimate). ")}
              <span className="text-muted">
                {say(
                  "Kanıtlanmadı: 24 coinin 23 gününde fiyat önce bu bölgeye 100 denemede 53 kez gitti, hata payı 50 ile 56 arası. Tek başına işlem sebebi olmasın.",
                  "Not proven: over 23 days of 24 coins the price went to this zone first 53 times out of 100, with a margin of 50 to 56. Never a reason to trade on its own.",
                )}
              </span>
            </p>
          )}
          <p className="text-xs text-muted">
            {say(
              "En yoğun üç bölge, tahmini dolar büyüklüğü. Coin sayfasında grafiğin sağındaki çubuklar tüm dağılımı gösterir.",
              "The three densest zones with their estimated size in dollars.",
            )}
          </p>
        </div>
      )}
    </Panel>
  );
}
