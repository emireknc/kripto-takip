"use client";

import { useEffect, useState } from "react";
import { LEARN } from "@/config/analysis";
import { dateTime, price } from "@/lib/format";
import type { ShadowStatus } from "@/lib/shadow";
import { Info, Message, Panel } from "./ui";

const share = (v: number) => `%${Math.round(v * 100)}`;
const change = (v: number) => `%${Math.abs(v * 100).toFixed(1).replace(".", ",")} ${v >= 0 ? "az" : "fazla"}`;

/** The model that learns every night, and how it compares with the site's own method. */
export function ShadowPanel() {
  const [state, setState] = useState<{ data?: ShadowStatus | null; error?: boolean }>({});
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      let ok = false;
      try {
        const res = await fetch("/api/shadow", { signal: AbortSignal.timeout(20_000) });
        if (res.ok) {
          const data = (await res.json()) as ShadowStatus | null;
          ok = true;
          if (!stopped) setState({ data });
        }
      } catch {
        // Reported below.
      }
      if (stopped) return;
      if (!ok) setState((p) => ({ ...p, error: true }));
      timer = setTimeout(load, ok ? 1_800_000 : 60_000);
    };
    void load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  const { data, error } = state;
  const inUse = data?.exam.results.filter((r) => r.passed).map((r) => `${r.hours} saat`) ?? [];
  return (
    <Panel
      title="Öğrenen model"
      note={data ? (inUse.length ? "kullanılıyor" : "deneme aşamasında") : undefined}
      action={
        <Info label="Öğrenen model nasıl çalışır?">
          <p>
            Her gece 8 coinin son 3 yılıyla kendini yeniden eğitir. Gün boyunca 4 saatte bir tahmin yazar; süre dolunca gerçek
            fiyatla ve sitenin kendi aralığıyla karşılaştırılır.
          </p>
          <p>
            Yön söylemez, fiyatın ne kadar oynayabileceğini tahmin eder. Aralıkları {share(LEARN.coverage)} tutmalı. Hata,
            aralığın genişliği ile aşıldığında verilen cezanın toplamıdır; az olması iyidir.
          </p>
          <p>
            Karar, canlı tahminlerle değil, günün her saatini kapsayan gece sınavıyla verilir. Bir süre sınavı geçerse site 1h
            grafikte o aralığı kendiliğinden bu modelden alır; sonraki sınavda kalırsa eski yönteme döner.
          </p>
        </Info>
      }
    >
      {error && <Message error>Öğrenen modelin durumu yüklenemedi. Yeniden deneniyor.</Message>}
      {data === undefined ? (
        !error && <Message>Yükleniyor…</Message>
      ) : data === null ? (
        <Message>Güncel bir model yok. Gece eğitimi durmuş olabilir; site kendi yöntemiyle çalışmaya devam ediyor.</Message>
      ) : (
        <div className="space-y-2 p-3 text-sm">
          <p>
            {inUse.length
              ? `Sınavı geçen süreler sitede kullanılıyor: ${inUse.join(", ")}.`
              : data.exam.counted
                ? `Son sınavda (${data.exam.counted} gün) hiçbir süre geçemedi. Sitede kullanılmıyor.`
                : `Sınav ${data.exam.first} günde yapılacak, şu an ${data.exam.days} gün birikti. Sitede kullanılmıyor.`}
          </p>
          {data.live.length > 0 && (
            <table className="w-full">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-1 text-left font-normal">Canlı tahmin</th>
                  <th className="text-right font-normal">Sonuç</th>
                  <th className="text-right font-normal">Tuttu (site)</th>
                  <th className="text-right font-normal">Hatası siteden</th>
                </tr>
              </thead>
              <tbody>
                {data.live.map((r) => (
                  <tr key={r.hours} className="border-t border-line">
                    <td className="py-1.5">{r.hours} saat</td>
                    <td className="num text-right">{r.results}</td>
                    <td className="num text-right">
                      {share(r.held)} <span className="text-muted">({share(r.siteHeld)})</span>
                    </td>
                    <td className="num text-right">{change(r.gain)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data.live.length > 0 && (
            <p className="text-xs text-muted">Canlı sonuçlar ilk haftalarda çok oynar; kararı bu tablo değil, gece sınavı verir.</p>
          )}
          {data.misses.length > 0 && (
            <div>
              <h3 className="text-xs text-muted">Son yanıldıkları</h3>
              <ul>
                {data.misses.map((e) => (
                  <li key={`${e.coinId}${e.candles}${e.asOf}`} className="num text-xs">
                    {e.base}, {dateTime(e.asOf)}, {e.candles} saat: {price(e.low, e.decimals)} – {price(e.high, e.decimals)} dedi,{" "}
                    {price(e.result!.price, e.decimals)} oldu.
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-muted">
            {data.waiting} tahmin süresinin dolmasını bekliyor. Son eğitim verisi: {dateTime(data.trainedTo)}.
          </p>
        </div>
      )}
    </Panel>
  );
}
