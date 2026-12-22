"use client";

import { useState } from "react";
import { TAKER_FEE } from "@/config/analysis";
import { price } from "@/lib/format";
import { calculateRisk } from "@/lib/liquidation";
import type { Coin, Side } from "@/lib/types";
import { Info, Panel } from "./ui";

const money = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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

export function RiskPanel({ coin, current }: { coin: Coin; current: number | undefined }) {
  const [side, setSide] = useState<Side>("long");
  const [entry, setEntry] = useState("");
  const [leverage, setLeverage] = useState("10");
  const [margin, setMargin] = useState("100");
  const [stop, setStop] = useState("");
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

  const warning = !result
    ? "Tüm alanlara sıfırdan büyük değer gir. Kaldıraç en az 1 olmalı."
    : result.impossible
      ? "Bu kaldıraçta başlangıç teminatı bakım teminatını karşılamıyor. Pozisyon açılır açılmaz likide olur."
      : result.stopOnWrongSide
        ? `Stop, ${side === "long" ? "long için girişin altında" : "short için girişin üstünde"} olmalı.`
        : result.stopBeyondLiquidation
          ? "Stop, likidasyon fiyatının ötesinde. Stop çalışmadan pozisyon likide olur ve teminatın tamamı gider."
          : null;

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
            hint={current ? `Güncel: ${current.toFixed(coin.decimals)}` : ""}
          />
          <Field label="Stop fiyatı" value={stop} onChange={setStop} hint="İsteğe bağlı" />
          <Field label="Kaldıraç (x)" value={leverage} onChange={setLeverage} />
          <Field label="Teminat (USDT)" value={margin} onChange={setMargin} />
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
              <dd>{money(result.size)} USDT</dd>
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
                <dd className="font-semibold text-down">
                  -{money(result.stopBeyondLiquidation ? +margin : result.stopLoss)} USDT
                </dd>
              </div>
            )}
          </dl>
        )}
      </div>
    </Panel>
  );
}
