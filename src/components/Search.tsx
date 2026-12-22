"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { price } from "@/lib/format";
import { searchCoins } from "@/lib/search";
import { useStore } from "@/lib/store";
import type { Coin } from "@/lib/types";
import { coins, getTicker, useTicker } from "@/state/market";
import { toggleWatch, watchlist } from "@/state/settings";
import { Message } from "./ui";

export function WatchButton({ id, base }: { id: string; base: string }) {
  const on = useStore(watchlist).includes(id);
  return (
    <button
      onClick={() => toggleWatch(id)}
      aria-label={on ? `${base} takip listesinden çıkar` : `${base} takip listesine ekle`}
      title={on ? "Listeden çıkar" : "Listeye ekle"}
      className={`btn-icon gap-1 whitespace-nowrap px-2 ${on ? "text-accent" : ""}`}
    >
      <span aria-hidden className="text-lg">
        {on ? "✓" : "+"}
      </span>
      <span className="text-xs">{on ? "Listende" : "Listeye ekle"}</span>
    </button>
  );
}

function Result({ coin }: { coin: Coin }) {
  const t = useTicker(coin.id);
  return (
    <li className="flex items-center border-b border-line last:border-0">
      <Link
        href={`/coin/${encodeURIComponent(coin.id)}`}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 hover:bg-raised"
      >
        <span className="font-semibold">{coin.base}</span>
        <span className="text-xs text-muted">{coin.tradfi ? "Hisse/emtia" : coin.market === "futures" ? "Vadeli" : "Spot"}</span>
        <span className="num ml-auto text-sm">{t ? price(t.price, coin.decimals) : "—"}</span>
      </Link>
      <WatchButton id={coin.id} base={coin.base} />
    </li>
  );
}

/** Search box with results; stays open so several coins can be added in a row. */
export function Search({ onClose }: { onClose: () => void }) {
  const { list, error } = useStore(coins);
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchCoins(list, query, (id) => getTicker(id)?.volume ?? 0), [list, query]);

  return (
    <div className="border-b border-line" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="p-3">
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Coin adı yaz: SOL, PEPE, BTC…"
          aria-label="Coin ara"
          autoComplete="off"
          className="field text-base sm:text-sm"
        />
      </div>
      {query.trim() && (
        <div className="max-h-[50vh] overflow-y-auto border-t border-line">
          {!list.length ? (
            <Message error={!!error}>
              {error ? `Coin listesi yüklenemedi: ${error} Yeniden deneniyor.` : "Coin listesi yükleniyor…"}
            </Message>
          ) : results.length ? (
            <ul>
              {results.map((c) => (
                <Result key={c.id} coin={c} />
              ))}
            </ul>
          ) : (
            <Message>“{query}” için USDT paritesi bulunamadı.</Message>
          )}
        </div>
      )}
    </div>
  );
}
