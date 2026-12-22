"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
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

function Result({ coin, onPick }: { coin: Coin; onPick: () => void }) {
  const t = useTicker(coin.id);
  return (
    <li className="flex items-center border-b border-line last:border-0">
      <Link
        href={`/coin/${encodeURIComponent(coin.id)}`}
        onClick={onPick}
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

export function Search() {
  const { list, error } = useStore(coins);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const results = useMemo(() => searchCoins(list, query, (id) => getTicker(id)?.volume ?? 0), [list, query]);
  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <div
      ref={box}
      className="relative"
      onBlur={(e) => !box.current?.contains(e.relatedTarget) && setOpen(false)}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Coin ara: SOL, PEPE, BTC…"
        aria-label="Coin ara"
        autoComplete="off"
        className="field text-base sm:text-sm"
      />
      {open && query.trim() && (
        <div
          tabIndex={-1}
          className="absolute inset-x-0 top-full z-50 mt-1 max-h-[60vh] overflow-y-auto rounded-lg border border-line bg-panel shadow-xl"
        >
          {!list.length ? (
            <Message error={!!error}>
              {error ? `Coin listesi yüklenemedi: ${error} Yeniden deneniyor.` : "Coin listesi yükleniyor…"}
            </Message>
          ) : results.length ? (
            <ul>
              {results.map((c) => (
                <Result key={c.id} coin={c} onPick={close} />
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
