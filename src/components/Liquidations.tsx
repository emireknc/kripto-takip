"use client";

import Link from "next/link";
import { clock, dateTime, price, usd } from "@/lib/format";
import { useStore } from "@/lib/store";
import { LARGE_USD, liquidations } from "@/state/liquidations";
import { coins } from "@/state/market";
import { setSetting, settings } from "@/state/settings";
import { Info, Message, Panel } from "./ui";

const FILTERS = [0, 1_000, 10_000, 50_000, 100_000];

/** Whole market, or one coin when `id` is given. */
export function LiquidationPanel({ id, rows = 50 }: { id?: string; rows?: number }) {
  const { since, events, total, byCoin } = useStore(liquidations);
  const { byId } = useStore(coins);
  const { minLiquidation: min } = useStore(settings);
  const sums = id ? (byCoin[id] ?? { long: 0, short: 0, count: 0 }) : total;
  const all = sums.long + sums.short;
  const shown = events.filter((e) => (!id || e.id === id) && e.usd >= min).slice(0, rows);

  return (
    <Panel
      title="Canlı likidasyonlar"
      note={since ? `site açıldığından beri (${dateTime(since)})` : "site açıldığından beri"}
      action={
        <Info label="Likidasyon verisi hakkında">
          <p>
            Binance bu akışta her coin için saniyede en fazla bir likidasyon yayınlar. Gerçek toplam burada görünenden yüksektir.
          </p>
          <p>Long: long pozisyon kapatıldı (satış emri). Short: short pozisyon kapatıldı (alış emri).</p>
          <p>Toplamlar sayfa yenilenince sıfırlanır.</p>
        </Info>
      }
    >
      <div className="space-y-3 border-b border-line p-3">
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-xs text-muted">Long likidasyon</dt>
            <dd className="num text-lg font-semibold text-down">{usd(sums.long)} USDT</dd>
          </div>
          <div className="text-right">
            <dt className="text-xs text-muted">Short likidasyon</dt>
            <dd className="num text-lg font-semibold text-up">{usd(sums.short)} USDT</dd>
          </div>
        </dl>
        <div aria-hidden className="flex h-1.5 overflow-hidden rounded bg-raised">
          {all > 0 && (
            <>
              <div className="bg-down" style={{ width: `${(sums.long / all) * 100}%` }} />
              <div className="flex-1 bg-up" />
            </>
          )}
        </div>
        <p className="text-xs text-muted">Akış tüm likidasyonların yalnızca bir kısmını içerir.</p>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">En az</span>
          <select value={min} onChange={(e) => setSetting("minLiquidation", +e.target.value)} className="field w-auto">
            {FILTERS.map((f) => (
              <option key={f} value={f}>
                {f ? `${f.toLocaleString("en-US")} USDT` : "Tümü"}
              </option>
            ))}
          </select>
        </label>
      </div>
      {shown.length ? (
        <div className="max-h-[60vh] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-panel text-xs text-muted">
              <tr>
                <th className="px-3 py-1.5 text-left font-normal">Saat</th>
                {!id && <th className="px-2 text-left font-normal">Coin</th>}
                <th className="px-2 text-left font-normal">Yön</th>
                <th className="px-2 text-right font-normal">Fiyat</th>
                <th className="px-3 text-right font-normal">USDT</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => {
                const coin = byId.get(e.id);
                const large = e.usd >= LARGE_USD;
                return (
                  <tr key={e.key} className={`border-t border-line ${large ? "bg-warn/15" : ""}`}>
                    <td className="num px-3 py-1.5 text-muted">{clock(e.time)}</td>
                    {!id && (
                      <td className="px-2">
                        <Link href={`/coin/${encodeURIComponent(e.id)}`} className="hover:underline">
                          {coin?.base ?? e.id}
                        </Link>
                      </td>
                    )}
                    <td className={`px-2 ${e.side === "long" ? "text-down" : "text-up"}`}>
                      {e.side === "long" ? "Long" : "Short"}
                    </td>
                    <td className="num px-2 text-right">{coin ? price(e.price, coin.decimals) : e.price}</td>
                    <td className={`num px-3 text-right ${large ? "font-bold text-warn" : ""}`}>{usd(e.usd)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Message>
          {min && all ? "Bu filtreye uyan likidasyon yok." : "Henüz likidasyon gelmedi. Yeni kayıtlar burada anında görünür."}
        </Message>
      )}
    </Panel>
  );
}
