"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { percent, price, usd } from "@/lib/format";
import { useStore } from "@/lib/store";
import { analyses, analysisKey } from "@/state/analyses";
import { coins, getTicker, tickerVersion, useTicker } from "@/state/market";
import { toggleWatch, watchlist } from "@/state/settings";
import { Search } from "./Search";
import { DirectionBadge, Message, Panel } from "./ui";

type SortKey = "name" | "price" | "change" | "volume" | "score";

function Row({ id }: { id: string }) {
  const { byId, list } = useStore(coins);
  const coin = byId.get(id);
  const t = useTicker(id);
  const entry = useStore(analyses)[analysisKey(id, "15m")];
  const base = coin?.base ?? id.replace(/USDT$/, "");
  const score = entry?.data?.score;
  return (
    <tr className="border-b border-line last:border-0 hover:bg-raised/50">
      <td className="p-0">
        <Link href={`/coin/${encodeURIComponent(id)}`} className="flex min-h-12 flex-col justify-center pl-3 pr-1">
          <span className="font-semibold">{base}</span>
          <span className="num text-xs text-muted sm:hidden">{t ? usd(t.volume) : "—"}</span>
          <span className="hidden text-xs text-muted sm:block">
            {coin ? (coin.market === "futures" ? "Vadeli" : "Spot") : list.length ? "Artık işlem görmüyor" : ""}
          </span>
        </Link>
      </td>
      <td className="num px-1 text-right sm:px-2">{t && coin ? price(t.price, coin.decimals) : "—"}</td>
      <td className={`num px-1 text-right sm:px-2 ${t ? (t.change >= 0 ? "text-up" : "text-down") : ""}`}>
        {t ? percent(t.change) : "—"}
      </td>
      <td className="num hidden px-2 text-right sm:table-cell">{t ? usd(t.volume) : "—"}</td>
      <td className="px-1 text-right sm:px-2">
        {score ? (
          <DirectionBadge compact direction={score.direction} score={score.total} />
        ) : (
          <span className="text-xs text-muted">{entry?.error ? "Yüklenemedi" : "…"}</span>
        )}
      </td>
      <td className="w-10 p-0 sm:w-20">
        <button
          onClick={() => toggleWatch(id)}
          aria-label={`${base} takip listesinden çıkar`}
          title="Listeden çıkar"
          className="btn-icon"
        >
          ✕ <span className="ml-1 hidden text-xs sm:inline">Çıkar</span>
        </button>
      </td>
    </tr>
  );
}

export function Watchlist() {
  const ids = useStore(watchlist);
  const version = useStore(tickerVersion);
  const scores = useStore(analyses);
  const { error } = useStore(coins);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);

  const [adding, setAdding] = useState(false);

  const sorted = useMemo(() => {
    void version; // prices live outside React; the version marks a change
    if (!sort) return ids;
    const value = (id: string): number | string => {
      if (sort.key === "name") return id;
      if (sort.key === "score") return scores[analysisKey(id, "15m")]?.data?.score.total ?? -Infinity;
      return getTicker(id)?.[sort.key] ?? -Infinity;
    };
    const dir = sort.desc ? -1 : 1;
    return [...ids].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      return x === y ? 0 : x < y ? -dir : dir;
    });
  }, [ids, sort, version, scores]);

  const head = (key: SortKey, label: string, className = "") => {
    const active = sort?.key === key;
    return (
      <th aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"} className={`p-0 font-normal ${className}`}>
        <button
          onClick={() =>
            setSort(active ? (sort.desc === (key !== "name") ? { key, desc: !sort.desc } : null) : { key, desc: key !== "name" })
          }
          className={`min-h-9 w-full cursor-pointer px-1 text-xs sm:px-2 hover:text-ink ${key === "name" || label === "Coin, hacim" ? "pl-3 text-left" : "text-right"} ${active ? "text-ink" : "text-muted"}`}
        >
          {label}
          {active && (sort.desc ? " ↓" : " ↑")}
        </button>
      </th>
    );
  };

  return (
    <Panel
      title="Takip listesi"
      note="Yön: 15m, kapanmış mumlar"
      action={
        <button onClick={() => setAdding(!adding)} aria-expanded={adding} className="btn text-sm">
          {adding ? "Kapat" : "+ Coin ekle"}
        </button>
      }
    >
      {adding && <Search onClose={() => setAdding(false)} />}
      {error && <Message error>Coin listesi yüklenemedi: {error} Yeniden deneniyor.</Message>}
      {ids.length ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line">
              {head("name", "Coin", "max-sm:hidden")}
              {head("volume", "Coin, hacim", "text-left sm:hidden")}
              {head("price", "Fiyat")}
              {head("change", "24 sa")}
              {head("volume", "Hacim", "hidden sm:table-cell")}
              {head("score", "Yön")}
              <th>
                <span className="sr-only">Çıkar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((id) => (
              <Row key={id} id={id} />
            ))}
          </tbody>
        </table>
      ) : (
        <Message>Listen boş. “Coin ekle” düğmesiyle başlayabilirsin.</Message>
      )}
    </Panel>
  );
}
