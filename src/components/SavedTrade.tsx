"use client";

import { price } from "@/lib/format";
import { isDone } from "@/lib/journal";
import { useStore } from "@/lib/store";
import { journal, journalCode, onServer, removeTrade, syncFailed } from "@/state/journal";

/** Id of a trade's row in the journal on the same page. */
export const tradeRow = (id: string) => `islem-${id}`;

function showInJournal(id: string) {
  const row = document.getElementById(tradeRow(id));
  if (!row) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  row.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
  row.animate([{ backgroundColor: "rgb(110 168 254 / 0.35)" }, { backgroundColor: "transparent" }], 2500);
}

/** Says what happened to the trade that was just written down; follows it until it is removed. */
export function SavedTrade({ id, onShow = showInJournal }: { id: string; onShow?: (id: string) => void }) {
  const trade = useStore(journal).find((t) => t.id === id);
  const code = useStore(journalCode);
  const stored = useStore(onServer).has(id);
  const failed = useStore(syncFailed);
  if (!trade) return null;
  const state = isDone(trade)
    ? "Bu işlem sonuçlandı."
    : trade.status === "open"
      ? `${price(trade.entry, trade.decimals)} girişinden açık. Site hedefi ve ${trade.liquidation ? "tahmini likidasyonu izliyor, çünkü likidasyon stoptan önce geliyor" : "stopu izliyor"}.`
      : `Giriş bekleniyor: fiyat ${price(trade.entry, trade.decimals)} olunca işlem başlamış sayılır.`;
  const place = !code
    ? "Bu tarayıcıya kaydedildi."
    : stored
      ? "✓ Sunucuya da kaydedildi."
      : failed
        ? "Sunucuya ulaşılamadı. İşlem bu tarayıcıda duruyor, yeniden denenecek."
        : "Sunucuya kaydediliyor…";
  return (
    <div className="rounded border border-up/40 bg-up/10 p-3 text-sm">
      <div role="status">
        <p className="font-semibold text-up">
          ✓ {trade.base} {trade.side === "long" ? "Long" : "Short"} günlüğe eklendi
        </p>
        <p className="mt-1">{state}</p>
        <p className={`mt-1 text-xs ${code && !stored && failed ? "text-warn" : "text-muted"}`}>{place}</p>
      </div>
      <div className="-mb-1 -ml-2.5 mt-1 flex">
        <button onClick={() => onShow(id)} className="chip text-accent">
          Günlükte göster
        </button>
        {!isDone(trade) && (
          <button onClick={() => removeTrade(id)} className="chip">
            Geri al
          </button>
        )}
      </div>
    </div>
  );
}
