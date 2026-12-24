"use client";

import { LIQUIDATION } from "@/config/analysis";
import { price, usd } from "@/lib/format";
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
      {!top(side).length && <p className="text-sm text-muted">Yakında bölge yok.</p>}
    </div>
  );
  const [above, below] = (["short", "long"] as const).map((side) => Math.max(0, ...(bins ?? []).map((b) => b[side])));
  // Price is said to be drawn to the densest zone: above means up.
  const pull = above === below ? null : above > below ? "long" : "short";
  return (
    <Panel
      title="Likidasyon bölgeleri"
      note="tahmini"
      action={
        <Info label="Tahmini bölgeler nasıl hesaplanır?">
          <p>Binance gerçek likidasyon fiyatlarını yayınlamaz. Bu bölgeler bir varsayımdır.</p>
          <p>Açık pozisyonun arttığı her mumda, ortalama fiyattan yeni long ve short açıldığı varsayılır.</p>
          <p>
            Kaldıraç dağılımı: {LIQUIDATION.leverages.map((l) => `${l.x}x %${l.share * 100}`).join(", ")}. Bakım teminatı %
            {LIQUIDATION.maintenanceRate * 100}.
          </p>
          <p>Fiyatın sonradan geçtiği bölgeler silinir. Kapanan pozisyonlar ve eklenen teminat bilinmez.</p>
        </Info>
      }
    >
      {coin.market !== "futures" ? (
        <Message>Bu coinin bu sembolle vadeli piyasası yok, likidasyon bölgesi hesaplanamaz.</Message>
      ) : bins === undefined ? (
        <Message>Hesaplanıyor…</Message>
      ) : bins === null ? (
        <Message error>Açık pozisyon verisi alınamadı, bölgeler hesaplanamıyor.</Message>
      ) : !bins.length ? (
        <Message>Fiyatın %{LIQUIDATION.maxDistance * 100} yakınında geçilmemiş bölge kalmadı.</Message>
      ) : (
        <div className="space-y-3 p-3">
          {list("short", "Short likidasyonları (fiyatın üstünde)", "text-accent")}
          {list("long", "Long likidasyonları (fiyatın altında)", "text-warn")}
          {pull && (
            <p className="text-sm">
              En yoğun bölge fiyatın {pull === "long" ? "üstünde" : "altında"}, bu{" "}
              <strong className={pull === "long" ? "text-up" : "text-down"}>{pull}</strong> yönüne hafif bir işaret (tahmini).{" "}
              <span className="text-muted">
                Kanıtlanmadı: 24 coinin 23 gününde fiyat önce bu bölgeye 100 denemede 53 kez gitti, hata payı 50 ile 56 arası. Tek
                başına işlem sebebi olmasın.
              </span>
            </p>
          )}
          <p className="text-xs text-muted">
            En yoğun üç bölge, tahmini dolar büyüklüğü. Coin sayfasında grafiğin sağındaki çubuklar tüm dağılımı gösterir.
          </p>
        </div>
      )}
    </Panel>
  );
}
