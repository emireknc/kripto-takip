"use client";

import { useState } from "react";
import { HOLD, TAKER_FEE } from "@/config/analysis";
import type { AnalysisTimeframe } from "@/lib/analysis";
import { pct, price } from "@/lib/format";
import { say } from "@/lib/lang";
import { calculateRisk } from "@/lib/liquidation";
import { RELEASES } from "@/lib/releases";
import { touchChance } from "@/lib/touch";
import { INTERVAL_MS, type Coin, type Side } from "@/lib/types";
import { createPersistentStore, useStore } from "@/lib/store";
import { addPosition, journal, type Position } from "@/state/journal";
import { useLearned } from "@/state/learned";
import { SavedTrade } from "./SavedTrade";
import { Info, Panel } from "./ui";

const money = (v: number) => price(v, 2);
const gain = (v: number) => `${v < 0 ? "-" : "+"}${money(Math.abs(v))}`;

function Field({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="text-xs text-muted">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={value}
        placeholder={hint}
        onChange={(e) => onChange(e.target.value)}
        className="field num mt-0.5 text-base sm:text-sm"
      />
    </label>
  );
}

const chance = (v: number) =>
  v < 0.01 ? say("%1’den az", "under 1%") : v > 0.99 ? say("%99’dan fazla", "over 99%") : pct(Math.round(v * 100));
/** The same for a narrow column. */
const shortChance = (v: number) => (v < 0.01 ? `<${pct(1)}` : v > 0.99 ? `>${pct(99)}` : chance(v));

/** Distances are shares of the entry price; null leaves the column out. */
function TouchChances(props: { coin: Coin; side: Side; stop: number | null; liquidation: number | null }) {
  const { coin, side, stop, liquidation } = props;
  const { data, error } = useLearned([coin], HOLD.tf)[coin.id];
  if (!data)
    return (
      <p className={`text-sm ${error ? "text-warn" : "text-muted"}`}>
        {error
          ? say(`Değme ihtimali hesaplanamadı: ${error} Yeniden deneniyor.`, `The chance could not be calculated: ${error} Trying again.`)
          : data === null
            ? say("Bu coinin geçmişi değme ihtimali için çok kısa.", "This coin’s history is too short for the chance.")
            : say("Değme ihtimali hesaplanıyor…", "Calculating the chance…")}
      </p>
    );
  const rows = data.hold.map((r) => ({
    time: say(`${r.hours} saat`, `${r.hours} h`),
    stop: stop === null ? null : touchChance(r.adverse[side], stop),
    liquidation: liquidation === null ? null : touchChance(r.adverse[side], liquidation),
  }));
  // The history holds only a few releases, so the chances are rougher then.
  const span = Math.max(...HOLD.hours) * INTERVAL_MS["1h"];
  const rough = RELEASES.some((r) => r.time >= data.asOf && r.time < data.asOf + span);
  const tight = rows.find((r) => r.stop !== null && r.stop >= 0.5);
  return (
    <div>
      <h3 className="text-sm font-semibold">{say("Fiyat buralara değer mi? (tahmini)", "Will the price touch these? (estimate)")}</h3>
      <table className="mt-1 w-full text-sm">
        <thead className="text-xs text-muted">
          <tr>
            <th className="py-1 text-left font-normal">{say("Süre içinde", "Within")}</th>
            {stop !== null && <th className="text-right font-normal">{say("Stopa değme", "Touches stop")}</th>}
            {liquidation !== null && <th className="text-right font-normal">{say("Likidasyona değme", "Touches liquidation")}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.time} className="border-t border-line">
              <td className="py-1.5">{r.time}</td>
              {r.stop !== null && <td className="num text-right font-semibold">{chance(r.stop)}</td>}
              {r.liquidation !== null && <td className="num text-right font-semibold">{chance(r.liquidation)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {tight && (
        <p role="status" className="mt-2 rounded bg-warn/15 p-2 text-sm text-warn">
          {say(
            `Stop yakın: ${tight.time} içinde değme ihtimali yarı yarıya ya da daha fazla. Yön doğru olsa bile stop çalışabilir.`,
            `Tight stop: within ${tight.time} the chance to touch it is half or more. It can be hit even when you are right about the side.`,
          )}
        </p>
      )}
      {rough && (
        <p role="status" className="mt-2 text-sm text-warn">
          {say("Bu sürede önemli bir ABD verisi açıklanacak. İhtimaller 10 puan ya da daha fazla şaşabilir.", "An important US figure comes out in this time. The chances can be off by 10 points or more.")}
        </p>
      )}
      {stop === null && <p className="mt-1 text-xs text-muted">{say("Stop fiyatı girersen ona değme ihtimali de görünür.", "Type a stop price to see the chance for it as well.")}</p>}
    </div>
  );
}

/** The chance that the price goes this far against each side; a small table for the card. */
function BoxChances({ coin, side, distance }: { coin: Coin; side: Side; distance: number }) {
  const { data, error } = useLearned([coin], HOLD.tf)[coin.id];
  if (!data)
    return (
      <p className={error ? "text-warn" : "text-muted"}>
        {error ? say("Değme ihtimali hesaplanamadı, yeniden deneniyor.", "The chance could not be calculated, trying again.") : data === null ? say("Bu coinin geçmişi çok kısa.", "This coin’s history is too short.") : say("İhtimal hesaplanıyor…", "Calculating…")}
      </p>
    );
  const chances = data.hold.map((r) => ({ ...r, chance: touchChance(r.adverse[side], distance) }));
  const near = chances.find((r) => r.chance >= 0.5);
  return (
    <>
      <table className="w-full">
        <thead className="text-xs text-muted">
          <tr>
            <th className="py-0.5 text-left font-normal">{say("Stopa değme, tahmini", "Touches stop, estimate")}</th>
            {data.hold.map((r) => (
              <th key={r.hours} className="whitespace-nowrap text-right font-normal">
                {say(`${r.hours} saat`, `${r.hours} h`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {([side, side === "long" ? "short" : "long"] as const).map((s) => (
            <tr key={s} className={s === side ? "font-semibold" : "text-muted"}>
              <td className="py-0.5">
                {s === "long" ? "Long" : "Short"}
                {s === side ? "" : say(" olsaydı", " instead")}
              </td>
              {data.hold.map((r) => (
                <td key={r.hours} className="num text-right">
                  {shortChance(touchChance(r.adverse[s], distance))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {near && <p className="text-warn">{say(`Stop yakın: ${near.hours} saatte değme ihtimali yarı yarıya ya da fazla.`, `Tight stop: the chance to touch it within ${near.hours} h is half or more.`)}</p>}
    </>
  );
}

/** Typed once, kept for every coin. */
const amounts = createPersistentStore("risk.v1", { leverage: "10", margin: "100" }, (raw) => {
  const r = raw as { leverage?: unknown; margin?: unknown } | null;
  return { leverage: String(r?.leverage ?? "10"), margin: String(r?.margin ?? "100") };
});

/** `drawn` is a position box from the CoinGlass chart; it fills in the prices whenever it changes.
 * With `onFull` only a small card is shown, with a way to the full panel. */
export function RiskPanel({
  coin,
  tf,
  current,
  drawn,
  onFull,
}: {
  coin: Coin;
  tf: AnalysisTimeframe;
  current: number | undefined;
  drawn?: (Position & { decimals: number }) | null;
  onFull?: () => void;
}) {
  const [side, setSide] = useState<Side>("long");
  const [entry, setEntry] = useState("");
  const { leverage, margin } = useStore(amounts);
  const [stop, setStop] = useState("");
  const [target, setTarget] = useState("");
  // By value: the same box can arrive again, and must not undo what was typed since.
  const [seen, setSeen] = useState<string | null>(null);
  const box = drawn && [drawn.side, drawn.entry, drawn.target, drawn.stop].join("|");
  if (drawn && box && box !== seen) {
    setSeen(box);
    setSide(drawn.side);
    setEntry(drawn.entry.toFixed(drawn.decimals));
    setTarget(drawn.target.toFixed(drawn.decimals));
    setStop(drawn.stop.toFixed(drawn.decimals));
  }
  const [saved, setSaved] = useState<{ key: string; id: string | null; error: string | null } | null>(null);
  const key = [side, entry, target, stop].join("|");
  const trades = useStore(journal);
  // Removed again, here or in the journal: the button works once more.
  const kept = !!saved?.id && trades.some((t) => t.id === saved.id);
  const done = kept && saved?.key === key;
  // The real rate needs an account. Small coins have higher rates, so assume more for them.
  const [mmr, setMmr] = useState(["BTC", "ETH"].includes(coin.base) ? "0.5" : "1.5");

  const entryPrice = entry === "" ? (current ?? NaN) : +entry;
  const result = calculateRisk({
    side,
    entry: entryPrice,
    leverage: +leverage,
    margin: +margin,
    stop: stop === "" ? null : +stop,
    target: +target || null,
    mmr: mmr === "" ? NaN : +mmr / 100,
  });

  const save = () => {
    const missing = [!(entryPrice > 0) && say("giriş", "entry"), !(+target > 0) && say("hedef", "target"), !(+stop > 0) && "stop"].filter(Boolean);
    const position = { side, entry: entryPrice, target: +target, stop: +stop, tools: drawn?.tools, lines: drawn?.lines };
    const liquidation = result?.stopBeyondLiquidation ? result.liquidation : undefined;
    const added = missing.length
      ? say(`Günlüğe eklenmedi. Eksik fiyat: ${missing.join(", ")}.`, `Not added to the journal. Missing price: ${missing.join(", ")}.`)
      : !result || result.impossible
        ? say("Günlüğe eklenmedi. Önce kaldıraç, teminat ve bakım teminatı oranını düzelt.", "Not added to the journal. First correct the leverage, margin and maintenance rate.")
        : addPosition(coin, { ...position, leverage: +leverage, liquidation, tf, entered: true });
    setSaved(typeof added === "string" ? { key, id: null, error: added } : { key, id: added.id, error: null });
  };

  const warning = !result
    ? say("Tüm alanlara sıfırdan büyük değer gir. Kaldıraç en az 1 olmalı.", "Type a value above zero in every field. The leverage must be at least 1.")
    : result.impossible
      ? say("Bu kaldıraçta başlangıç teminatı bakım teminatını karşılamıyor. Pozisyon açılır açılmaz likide olur.", "At this leverage the margin does not cover the maintenance margin. The position would be liquidated at once.")
      : result.stopOnWrongSide
        ? side === "long"
          ? say("Stop, long için girişin altında olmalı.", "For a long, the stop must be below the entry.")
          : say("Stop, short için girişin üstünde olmalı.", "For a short, the stop must be above the entry.")
        : result.stopBeyondLiquidation
          ? say("Stop, likidasyon fiyatının ötesinde. Stop çalışmadan pozisyon likide olur ve teminatın tamamı gider.", "The stop is beyond the liquidation price. The position is liquidated before the stop works, and the whole margin is lost.")
          : null;

  const distance = Math.abs(+stop / entryPrice - 1);
  if (onFull)
    return (
      <div className="space-y-2 text-sm">
        <p className="num flex flex-wrap gap-x-3">
          <span className={side === "long" ? "font-semibold text-up" : "font-semibold text-down"}>
            {coin.base} {side === "long" ? "Long" : "Short"} {price(entryPrice, coin.decimals)}
          </span>
          <span className="text-muted">Stop {pct((distance * 100).toFixed(2))}</span>
          <span className="text-muted">{say("Hedef", "Target")} {pct((Math.abs(+target / entryPrice - 1) * 100).toFixed(2))}</span>
        </p>
        {result && !result.impossible && !result.stopOnWrongSide && !result.stopBeyondLiquidation && (
          <>
            <BoxChances coin={coin} side={side} distance={distance} />
            <p className="num text-muted">
              {say("Stopta", "At stop")} <strong className="text-down">-{money(result.stopLoss!)}</strong>
              {result.profit !== null && (
                <>
                  , {say("hedefte", "at target")}{" "}
                  <strong className={result.profit > 0 ? "text-up" : "text-down"}>{gain(result.profit)}</strong>
                </>
              )}{" "}
              ({leverage}x, ${margin} {say("teminat", "margin")})
            </p>
            {result.breakEven !== null && (
              <p className="text-muted">
                {say("Zarar etmemek için gereken kazanma oranı", "Win rate needed to break even")}:{" "}
                <strong className="text-ink">{pct(Math.ceil(result.breakEven * 100))}</strong>
              </p>
            )}
          </>
        )}
        {warning && <p className="rounded bg-warn/15 p-2 text-warn">{warning}</p>}
        {kept && done && saved?.id ? (
          <SavedTrade id={saved.id} onShow={onFull} />
        ) : (
          <>
            <button onClick={save} className="btn w-full bg-accent/20 text-accent transition active:scale-[0.98]">
              {say("Günlüğe ekle", "Add to journal")}
            </button>
            {saved?.key === key && saved.error && (
              <p role="alert" className="rounded bg-warn/15 p-2 text-warn">
                {saved.error}
              </p>
            )}
          </>
        )}
        <button onClick={onFull} className="chip -ml-2.5 text-accent">
          {say("Kaldıracı değiştir, tüm paneli aç", "Change the leverage, open the full panel")}
        </button>
      </div>
    );

  return (
    <Panel
      title={say("Risk hesaplayıcı", "Risk calculator")}
      note={say("izole teminat, tahmini", "isolated margin, estimate")}
      action={
        <Info label={say("Hesaplama varsayımları", "Assumptions")}>
          <p>{say("Tek yönlü, izole teminatlı tek pozisyon varsayılır. Funding ve likidasyon ücreti dahil değildir.", "Assumes a single one-way position with isolated margin. Funding and the liquidation fee are not included.")}</p>
          <p>
            {say(`Komisyon her yönde %${(TAKER_FEE * 100).toFixed(2)} (piyasa emri).`, `Fee ${(TAKER_FEE * 100).toFixed(2)}% each way (market order).`)}
          </p>
          <p>
            {say("Bakım teminatı oranı coine ve pozisyon büyüklüğüne göre değişir. Kesin oranı ve likidasyon fiyatını Binance’te kontrol et.", "The maintenance rate depends on the coin and the position size. Check the exact rate and liquidation price on Binance.")}
          </p>
          <p>
            {say("Değme ihtimali, coinin geçmişinde fiyatın bu sürelerde ters yönde ne kadar gittiğinden hesaplanır ve şu anki hareketliliğe göre ayarlanır. Pozisyon şimdi açılıyor sayılır. Hangi yönün kazanacağını söylemez. Günün saati ve hafta sonu da hesaba katılır. Süreler grafiğin zaman diliminden bağımsızdır.", "The chance comes from how far the price went against a position within these times in the coin’s past, adjusted to how much it moves now. The position counts as opened now. It does not say which side will win. The hour and the weekend are included. The times do not depend on the chart’s timeframe.")}
          </p>
          <p>
            {say("8 coinin son bir yılında sınandı: söylenen ihtimalle gerçekleşen en fazla 2 puan ayrıştı. ABD verisi açıklanırken fark daha büyük olabilir. Çok düşük ihtimaller, ani çöküşlerde olduğundan küçük görünebilir. Binance likidasyonda mark fiyatı kullanır, bu tahmin son fiyatı kullanır.", "Tested on the last year of 8 coins: the stated chance and what happened differed by at most 2 points. Around US figures the gap can be larger. Very low chances can look smaller than they are in a sudden crash. Binance liquidates by the mark price; this estimate uses the last price.")}
          </p>
        </Info>
      }
    >
      <div className="space-y-3 p-3">
        <div role="group" aria-label={say("Pozisyon yönü", "Side of the position")} className="grid grid-cols-2 gap-2">
          {(["long", "short"] as const).map((s) => (
            <button
              key={s}
              aria-pressed={side === s}
              onClick={() => setSide(s)}
              className={`btn ${side === s ? (s === "long" ? "bg-up/20 text-up" : "bg-down/20 text-down") : "text-muted"}`}
            >
              {s === "long" ? "Long" : "Short"}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={say("Giriş fiyatı", "Entry price")}
            value={entry}
            onChange={setEntry}
            hint={current ? `${say("Güncel", "Now")}: ${price(current, coin.decimals)}` : ""}
          />
          <Field label={say("Stop fiyatı", "Stop price")} value={stop} onChange={setStop} hint={say("İsteğe bağlı", "Optional")} />
          <Field label={say("Hedef fiyatı", "Target price")} value={target} onChange={setTarget} hint={say("Günlük için", "For the journal")} />
          <Field
            label={say("Kaldıraç (x)", "Leverage (x)")}
            value={leverage}
            onChange={(v) => amounts.set((p) => ({ ...p, leverage: v }))}
          />
          <Field label={say("Teminat ($)", "Margin ($)")} value={margin} onChange={(v) => amounts.set((p) => ({ ...p, margin: v }))} />
          <Field label={say("Bakım teminatı oranı (%)", "Maintenance rate (%)")} value={mmr} onChange={setMmr} />
        </div>
        {warning && (
          <p role="alert" className="rounded bg-warn/15 p-2 text-sm text-warn">
            {warning}
          </p>
        )}
        {result && !result.impossible && (
          <dl className="num space-y-1 text-sm [&>div]:flex [&>div]:justify-between [&_dt]:text-muted">
            <div>
              <dt>{say("Pozisyon büyüklüğü", "Position size")}</dt>
              <dd>{money(result.size)}</dd>
            </div>
            <div>
              <dt>{say("Tahmini likidasyon fiyatı", "Estimated liquidation price")}</dt>
              <dd className="font-semibold">{result.liquidation > 0 ? price(result.liquidation, coin.decimals) : say("Yok", "None")}</dd>
            </div>
            <div>
              <dt>{say("Girişe uzaklığı", "Distance from the entry")}</dt>
              <dd>{(result.liquidationDistance * 100).toFixed(2)}%</dd>
            </div>
            {result.stopLoss !== null && !result.stopOnWrongSide && (
              <div>
                <dt>
                  {result.stopBeyondLiquidation
                    ? say("Olası kayıp (likidasyon)", "Possible loss (liquidation)")
                    : say(`Stopta kayıp (${money(result.fees!)} komisyon dahil)`, `Loss at the stop (with ${money(result.fees!)} fees)`)}
                </dt>
                <dd className="font-semibold text-down">-{money(result.stopBeyondLiquidation ? +margin : result.stopLoss)}</dd>
              </div>
            )}
            {result.profit !== null && (
              <div>
                <dt>{say("Hedefte kazanç (komisyon düşülmüş)", "Gain at the target (after fees)")}</dt>
                <dd className={`font-semibold ${result.profit > 0 ? "text-up" : "text-down"}`}>{gain(result.profit)}</dd>
              </div>
            )}
            {result.breakEven !== null && !result.stopOnWrongSide && !result.stopBeyondLiquidation && (
              <div>
                <dt>{say("Zarar etmemek için gereken kazanma oranı", "Win rate needed to break even")}</dt>
                <dd>{pct(Math.ceil(result.breakEven * 100))}</dd>
              </div>
            )}
          </dl>
        )}
        {result && !result.impossible && !result.stopOnWrongSide && (
          <TouchChances
            coin={coin}
            side={side}
            stop={stop === "" || result.stopBeyondLiquidation ? null : Math.abs(+stop / entryPrice - 1)}
            liquidation={result.liquidation > 0 ? result.liquidationDistance : null}
          />
        )}
        {result && current && Math.abs(entryPrice / current - 1) > 0.003 && (
          <p className="text-sm text-muted">
            {say("Fiyat şu an girişte değil. İhtimaller, pozisyon girişten açıldıktan sonrası içindir; fiyatın girişe gelip gelmeyeceğini söylemez.", "The price is not at the entry now. The chances are for after the position opens there; they do not say whether the price will get there.")}
          </p>
        )}
        <div>
          <button
            onClick={save}
            disabled={done}
            className={`btn w-full transition active:scale-[0.98] disabled:opacity-100 ${done ? "bg-up/20 text-up hover:bg-up/20" : "bg-accent/20 text-accent"}`}
          >
            {done ? say("✓ Günlüğe eklendi", "✓ Added to the journal") : say("Günlüğe ekle", "Add to journal")}
          </button>
          {saved?.key === key && saved.error ? (
            <p role="alert" className="mt-2 rounded bg-warn/15 p-2 text-sm text-warn">
              {saved.error}
            </p>
          ) : kept && saved?.id ? (
            <div className="mt-2">
              <SavedTrade id={saved.id} />
            </div>
          ) : (
            <p className="mt-1 text-xs text-muted">{say("Yazdığın girişten işleme girmiş sayılırsın, sonucu site izler. Binance’te işlem açmaz.", "You count as in from the entry you typed, and the site follows the result. It places no order on Binance.")}</p>
          )}
        </div>
      </div>
    </Panel>
  );
}
