"use client";

import { useState } from "react";
import { HOLD, TAKER_FEE } from "@/config/analysis";
import type { AnalysisTimeframe } from "@/lib/analysis";
import { price } from "@/lib/format";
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

const chance = (v: number) => (v < 0.01 ? "%1’den az" : v > 0.99 ? "%99’dan fazla" : `%${Math.round(v * 100)}`);

/** Distances are shares of the entry price; null leaves the column out. */
function TouchChances(props: { coin: Coin; side: Side; stop: number | null; liquidation: number | null }) {
  const { coin, side, stop, liquidation } = props;
  const { data, error } = useLearned([coin], HOLD.tf)[coin.id];
  if (!data)
    return (
      <p className={`text-sm ${error ? "text-warn" : "text-muted"}`}>
        {error
          ? `Değme ihtimali hesaplanamadı: ${error} Yeniden deneniyor.`
          : data === null
            ? "Bu coinin geçmişi değme ihtimali için çok kısa."
            : "Değme ihtimali hesaplanıyor…"}
      </p>
    );
  const rows = data.hold.map((r) => ({
    time: `${r.hours} saat`,
    stop: stop === null ? null : touchChance(r.adverse[side], stop),
    liquidation: liquidation === null ? null : touchChance(r.adverse[side], liquidation),
  }));
  // The history holds only a few releases, so the chances are rougher then.
  const span = Math.max(...HOLD.hours) * INTERVAL_MS["1h"];
  const rough = RELEASES.some((r) => r.time >= data.asOf && r.time < data.asOf + span);
  const tight = rows.find((r) => r.stop !== null && r.stop >= 0.5);
  return (
    <div>
      <h3 className="text-sm font-semibold">Fiyat buralara değer mi? (tahmini)</h3>
      <table className="mt-1 w-full text-sm">
        <thead className="text-xs text-muted">
          <tr>
            <th className="py-1 text-left font-normal">Süre içinde</th>
            {stop !== null && <th className="text-right font-normal">Stopa değme</th>}
            {liquidation !== null && <th className="text-right font-normal">Likidasyona değme</th>}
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
          Stop yakın: {tight.time} içinde değme ihtimali yarı yarıya ya da daha fazla. Yön doğru olsa bile stop çalışabilir.
        </p>
      )}
      {rough && (
        <p role="status" className="mt-2 text-sm text-warn">
          Bu sürede önemli bir ABD verisi açıklanacak. İhtimaller 10 puan ya da daha fazla şaşabilir.
        </p>
      )}
      {stop === null && <p className="mt-1 text-xs text-muted">Stop fiyatı girersen ona değme ihtimali de görünür.</p>}
    </div>
  );
}

/** The chance that the price goes this far against each side; a small table for the card. */
function BoxChances({ coin, side, distance }: { coin: Coin; side: Side; distance: number }) {
  const { data, error } = useLearned([coin], HOLD.tf)[coin.id];
  if (!data)
    return (
      <p className={error ? "text-warn" : "text-muted"}>
        {error ? "Değme ihtimali hesaplanamadı, yeniden deneniyor." : data === null ? "Bu coinin geçmişi çok kısa." : "İhtimal hesaplanıyor…"}
      </p>
    );
  const chances = data.hold.map((r) => ({ ...r, chance: touchChance(r.adverse[side], distance) }));
  const near = chances.find((r) => r.chance >= 0.5);
  return (
    <>
      <table className="w-full">
        <thead className="text-xs text-muted">
          <tr>
            <th className="py-0.5 text-left font-normal">Stopa değme, tahmini</th>
            {data.hold.map((r) => (
              <th key={r.hours} className="whitespace-nowrap text-right font-normal">
                {r.hours} saat
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {([side, side === "long" ? "short" : "long"] as const).map((s) => (
            <tr key={s} className={s === side ? "font-semibold" : "text-muted"}>
              <td className="py-0.5">
                {s === "long" ? "Long" : "Short"}
                {s === side ? "" : " olsaydı"}
              </td>
              {data.hold.map((r) => (
                <td key={r.hours} className="num text-right">
                  {chance(touchChance(r.adverse[s], distance)).replace("%1’den az", "<%1").replace("%99’dan fazla", ">%99")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {near && <p className="text-warn">Stop yakın: {near.hours} saatte değme ihtimali yarı yarıya ya da fazla.</p>}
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
    mmr: mmr === "" ? NaN : +mmr / 100,
  });

  const save = () => {
    const missing = [!(entryPrice > 0) && "giriş", !(+target > 0) && "hedef", !(+stop > 0) && "stop"].filter(Boolean);
    const position = { side, entry: entryPrice, target: +target, stop: +stop, tools: drawn?.tools, lines: drawn?.lines };
    const liquidation = result?.stopBeyondLiquidation ? result.liquidation : undefined;
    const added = missing.length
      ? `Günlüğe eklenmedi. Eksik fiyat: ${missing.join(", ")}.`
      : !result || result.impossible
        ? "Günlüğe eklenmedi. Önce kaldıraç, teminat ve bakım teminatı oranını düzelt."
        : addPosition(coin, { ...position, leverage: +leverage, liquidation, tf, entered: true });
    setSaved(typeof added === "string" ? { key, id: null, error: added } : { key, id: added.id, error: null });
  };

  const warning = !result
    ? "Tüm alanlara sıfırdan büyük değer gir. Kaldıraç en az 1 olmalı."
    : result.impossible
      ? "Bu kaldıraçta başlangıç teminatı bakım teminatını karşılamıyor. Pozisyon açılır açılmaz likide olur."
      : result.stopOnWrongSide
        ? `Stop, ${side === "long" ? "long için girişin altında" : "short için girişin üstünde"} olmalı.`
        : result.stopBeyondLiquidation
          ? "Stop, likidasyon fiyatının ötesinde. Stop çalışmadan pozisyon likide olur ve teminatın tamamı gider."
          : null;

  const distance = Math.abs(+stop / entryPrice - 1);
  if (onFull)
    return (
      <div className="space-y-2 text-sm">
        <p className="num flex flex-wrap gap-x-3">
          <span className={side === "long" ? "font-semibold text-up" : "font-semibold text-down"}>
            {coin.base} {side === "long" ? "Long" : "Short"} {price(entryPrice, coin.decimals)}
          </span>
          <span className="text-muted">Stop %{(distance * 100).toFixed(2)}</span>
          <span className="text-muted">Hedef %{(Math.abs(+target / entryPrice - 1) * 100).toFixed(2)}</span>
        </p>
        {result && !result.impossible && !result.stopOnWrongSide && !result.stopBeyondLiquidation && (
          <>
            <BoxChances coin={coin} side={side} distance={distance} />
            <p className="num text-muted">
              Stopta kayıp: <strong className="text-down">-{money(result.stopLoss!)}</strong> ({leverage}x, ${margin} teminat)
            </p>
          </>
        )}
        {warning && <p className="rounded bg-warn/15 p-2 text-warn">{warning}</p>}
        {kept && done && saved?.id ? (
          <SavedTrade id={saved.id} onShow={onFull} />
        ) : (
          <>
            <button onClick={save} className="btn w-full bg-accent/20 text-accent transition active:scale-[0.98]">
              Günlüğe ekle
            </button>
            {saved?.key === key && saved.error && (
              <p role="alert" className="rounded bg-warn/15 p-2 text-warn">
                {saved.error}
              </p>
            )}
          </>
        )}
        <button onClick={onFull} className="chip -ml-2.5 text-accent">
          Kaldıracı değiştir, tüm paneli aç
        </button>
      </div>
    );

  return (
    <Panel
      title="Risk hesaplayıcı"
      note="izole teminat, tahmini"
      action={
        <Info label="Hesaplama varsayımları">
          <p>Tek yönlü, izole teminatlı tek pozisyon varsayılır. Funding ve likidasyon ücreti dahil değildir.</p>
          <p>Komisyon her yönde %{(TAKER_FEE * 100).toFixed(2)} (piyasa emri).</p>
          <p>
            Bakım teminatı oranı coine ve pozisyon büyüklüğüne göre değişir. Kesin oranı ve likidasyon fiyatını Binance’te kontrol
            et.
          </p>
          <p>
            Değme ihtimali, coinin geçmişinde fiyatın bu sürelerde ters yönde ne kadar gittiğinden hesaplanır ve şu anki
            hareketliliğe göre ayarlanır. Pozisyon şimdi açılıyor sayılır. Hangi yönün kazanacağını söylemez. Günün saati ve hafta
            sonu da hesaba katılır. Süreler grafiğin zaman diliminden bağımsızdır.
          </p>
          <p>
            8 coinin son bir yılında sınandı: söylenen ihtimalle gerçekleşen en fazla 2 puan ayrıştı. ABD verisi açıklanırken
            fark daha büyük olabilir. Çok düşük ihtimaller, ani çöküşlerde olduğundan küçük görünebilir. Binance likidasyonda mark
            fiyatı kullanır, bu tahmin son fiyatı kullanır.
          </p>
        </Info>
      }
    >
      <div className="space-y-3 p-3">
        <div role="group" aria-label="Pozisyon yönü" className="grid grid-cols-2 gap-2">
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
            label="Giriş fiyatı"
            value={entry}
            onChange={setEntry}
            hint={current ? `Güncel: ${price(current, coin.decimals)}` : ""}
          />
          <Field label="Stop fiyatı" value={stop} onChange={setStop} hint="İsteğe bağlı" />
          <Field label="Hedef fiyatı" value={target} onChange={setTarget} hint="Günlük için" />
          <Field
            label="Kaldıraç (x)"
            value={leverage}
            onChange={(v) => amounts.set((p) => ({ ...p, leverage: v }))}
          />
          <Field label="Teminat ($)" value={margin} onChange={(v) => amounts.set((p) => ({ ...p, margin: v }))} />
          <Field label="Bakım teminatı oranı (%)" value={mmr} onChange={setMmr} />
        </div>
        {warning && (
          <p role="alert" className="rounded bg-warn/15 p-2 text-sm text-warn">
            {warning}
          </p>
        )}
        {result && !result.impossible && (
          <dl className="num space-y-1 text-sm [&>div]:flex [&>div]:justify-between [&_dt]:text-muted">
            <div>
              <dt>Pozisyon büyüklüğü</dt>
              <dd>{money(result.size)}</dd>
            </div>
            <div>
              <dt>Tahmini likidasyon fiyatı</dt>
              <dd className="font-semibold">{result.liquidation > 0 ? price(result.liquidation, coin.decimals) : "Yok"}</dd>
            </div>
            <div>
              <dt>Girişe uzaklığı</dt>
              <dd>{(result.liquidationDistance * 100).toFixed(2)}%</dd>
            </div>
            {result.stopLoss !== null && !result.stopOnWrongSide && (
              <div>
                <dt>
                  {result.stopBeyondLiquidation
                    ? "Olası kayıp (likidasyon)"
                    : `Stopta kayıp (${money(result.fees!)} komisyon dahil)`}
                </dt>
                <dd className="font-semibold text-down">-{money(result.stopBeyondLiquidation ? +margin : result.stopLoss)}</dd>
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
            Fiyat şu an girişte değil. İhtimaller, pozisyon girişten açıldıktan sonrası içindir; fiyatın girişe gelip gelmeyeceğini
            söylemez.
          </p>
        )}
        <div>
          <button
            onClick={save}
            disabled={done}
            className={`btn w-full transition active:scale-[0.98] disabled:opacity-100 ${done ? "bg-up/20 text-up hover:bg-up/20" : "bg-accent/20 text-accent"}`}
          >
            {done ? "✓ Günlüğe eklendi" : "Günlüğe ekle"}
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
            <p className="mt-1 text-xs text-muted">Yazdığın girişten işleme girmiş sayılırsın, sonucu site izler. Binance’te işlem açmaz.</p>
          )}
        </div>
      </div>
    </Panel>
  );
}
