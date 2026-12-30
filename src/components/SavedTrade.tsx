"use client";

import { price } from "@/lib/format";
import { isDone } from "@/lib/journal";
import { say } from "@/lib/lang";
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
  const entry = price(trade.entry, trade.decimals);
  const state = isDone(trade)
    ? say("Bu işlem sonuçlandı.", "This trade is finished.")
    : trade.status === "open"
      ? say(
          `${entry} girişinden açık. Site hedefi ve ${trade.liquidation ? "tahmini likidasyonu izliyor, çünkü likidasyon stoptan önce geliyor" : "stopu izliyor"}.`,
          `Open from ${entry}. The site watches the target and ${trade.liquidation ? "the estimated liquidation, because it comes before the stop" : "the stop"}.`,
        )
      : say(
          `Giriş bekleniyor: fiyat ${entry} olunca işlem başlamış sayılır.`,
          `Waiting for the entry: the trade starts when the price reaches ${entry}.`,
        );
  const place = !code
    ? say("Bu tarayıcıya kaydedildi.", "Saved in this browser.")
    : stored
      ? say("✓ Sunucuya da kaydedildi.", "✓ Also saved on the server.")
      : failed
        ? say(
            "Sunucuya ulaşılamadı. İşlem bu tarayıcıda duruyor, yeniden denenecek.",
            "The server could not be reached. The trade is kept in this browser and will be sent again.",
          )
        : say("Sunucuya kaydediliyor…", "Saving on the server…");
  return (
    <div className="rounded border border-up/40 bg-up/10 p-3 text-sm">
      <div role="status">
        <p className="font-semibold text-up">
          ✓ {trade.base} {trade.side === "long" ? "Long" : "Short"} {say("günlüğe eklendi", "added to the journal")}
        </p>
        <p className="mt-1">{state}</p>
        <p className={`mt-1 text-xs ${code && !stored && failed ? "text-warn" : "text-muted"}`}>{place}</p>
      </div>
      <div className="-mb-1 -ml-2.5 mt-1 flex">
        <button onClick={() => onShow(id)} className="chip text-accent">
          {say("Günlükte göster", "Show in the journal")}
        </button>
        {!isDone(trade) && (
          <button onClick={() => removeTrade(id)} className="chip">
            {say("Geri al", "Undo")}
          </button>
        )}
      </div>
    </div>
  );
}
