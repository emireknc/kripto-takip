"use client";

import Link from "next/link";
import { FORECAST, LEARN } from "@/config/analysis";
import type { AnalysisTimeframe } from "@/lib/analysis";
import { duration } from "@/lib/drawings";
import { day, eventTime, price } from "@/lib/format";
import type { Forecast } from "@/lib/forecast";
import { lessons } from "@/lib/journal";
import type { Learned, Plan } from "@/lib/learn";
import { RELEASE_INFO, RELEASES } from "@/lib/releases";
import { useStore } from "@/lib/store";
import { INTERVAL_MS, type Coin } from "@/lib/types";
import { addDrawing, drawings, setUi } from "@/state/drawings";
import { journal } from "@/state/journal";
import { useLearned } from "@/state/learned";
import { coins } from "@/state/market";
import { watchlist } from "@/state/settings";
import { Info, Message, Panel, useNow } from "./ui";

const share = (v: number) => `%${Math.round(v * 100)}`;
const signedR = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}R`;
const NAME = { long: "Long", short: "Short" } as const;

/** The side the model leans to, only when it is above break-even. */
function lean(l: Learned): Plan | null {
  const [best] = [l.plans.long, l.plans.short].sort((a, b) => b.probability - b.breakEven - (a.probability - a.breakEven));
  return best.probability > best.breakEven ? best : null;
}

const HowItLearns = () => (
  <Info label="Site bunu nasıl öğreniyor?">
    <p>
      Coinin son {LEARN.candles.toLocaleString("en-US")} mumuna bakar. Her mumda “buradan girilseydi önce hedef mi, stop mu
      gelirdi?” sorusunun cevabını öğrenir. Her mum kapanışında yeniden öğrenir.
    </p>
    <p>
      Eski {share(LEARN.trainShare)} ile öğrenir, kalan yeni kısımla sınanır. Sınav dönemini öğrenirken hiç görmez. “Kanıtlandı”
      yazması için sonucun şans payını aşması gerekir.
    </p>
    <p>
      Hedef {LEARN.targetAtr}, stop {LEARN.stopAtr} ortalama mum boyu (ATR) uzaklıktadır. Komisyon dahildir; funding ve fiyat
      kayması dahil değildir. R, riske attığın tutardır.
    </p>
    <p>
      Aralık, coinin son günlerde ne kadar oynadığına göre daralır veya genişler. 1h ve üstünde günün saatini ve hafta sonunu da
      öğrenir.
    </p>
    <p>
      ABD enflasyonu, istihdamı ve Fed faiz kararı aralığın içine düşüyorsa aralık buna göre genişler (1d hariç). 5m grafikte bu
      saatlerde aralık yine de sık aşılır.
    </p>
    <p>
      Grafikteki kesikli çizgiler, geçmişte şu ana en çok benzeyen anlardan sonra yükselenlerin ve düşenlerin orta değeridir.
      Fiyat bu çizgiyi adım adım izlemez.
    </p>
    <p>Haberler modele girmez: denemede tahmini belirgin iyileştirmedi. Haberlerin etkisi işlem günlüğünde izlenir.</p>
  </Info>
);

function PlanCard({ plan, coin, tf, asOf }: { plan: Plan; coin: Coin; tf: AnalysisTimeframe; asOf: number }) {
  const { exam } = plan;
  const lines = useStore(drawings)[coin.id] ?? [];
  const mine = lessons(useStore(journal).filter((t) => t.side === plan.side)).all;
  // The visitor's own horizontal lines the price would have to cross.
  const [from, to] = [plan.entry, plan.target].sort((a, b) => a - b);
  const inTheWay = lines
    .filter((d) => (d.tool === "hline" || d.tool === "hray") && d.points[0].p > from && d.points[0].p < to)
    .map((d) => price(d.points[0].p, coin.decimals));

  const draw = () => {
    const id = crypto.randomUUID();
    const end = asOf + 20 * INTERVAL_MS[tf];
    addDrawing(coin.id, {
      id,
      tool: plan.side,
      color: "#dde3ec",
      width: 2,
      points: [
        { t: asOf, p: plan.entry },
        { t: end, p: plan.target },
        { t: end, p: plan.stop },
      ].map((x) => ({ ...x, p: +x.p.toFixed(coin.decimals) })),
    });
    setUi({ tool: null, selected: id, hidden: false });
  };

  return (
    <li className="border-t border-line p-3 text-sm">
      <div className="flex items-center gap-3">
        <strong className={plan.side === "long" ? "text-up" : "text-down"}>{NAME[plan.side]} girilirse</strong>
        <span className={`text-xs font-semibold ${exam.proven ? "text-up" : "text-warn"}`}>
          {exam.proven ? "Sınavda kanıtlandı" : "Kanıtlanmadı"}
        </span>
        <button onClick={draw} className="chip ml-auto text-accent">
          Grafiğe çiz
        </button>
      </div>
      <dl className="mt-1 grid grid-cols-3 gap-2">
        {(
          [
            ["Giriş", plan.entry, ""],
            ["Hedef", plan.target, "text-up"],
            ["Stop", plan.stop, "text-down"],
          ] as const
        ).map(([label, value, tone]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label} (yaklaşık)</dt>
            <dd className={`num font-semibold ${tone}`}>{price(value, coin.decimals)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-muted">
        Hedefin stoptan önce gelme ihtimali tahmini {share(plan.probability)}. Komisyonla başa baş için en az{" "}
        {share(plan.breakEven)} gerekir.
      </p>
      <p className="mt-1 text-muted">
        {exam.trades
          ? `Sınavda ${exam.trades} işlem çıktı, ${share(exam.winRate!)} kazandı, işlem başına ortalama ${signedR(exam.averageR!)}.`
          : "Sınav döneminde bu yönde hiç işlem çıkmadı."}
      </p>
      {mine && (
        <p className="mt-1">
          Senin {plan.side} işlemlerin: {mine.trades} sonuç, {share(mine.winRate)} kazandı, ortalama {signedR(mine.averageR)}.
        </p>
      )}
      {inTheWay.length > 0 && <p className="mt-1">Hedefe giderken senin çizgilerin var: {inTheWay.join(", ")}.</p>}
    </li>
  );
}

/** Both ways the price could go, and how earlier forecasts of this kind turned out. */
function ForecastSection({ forecast: f, coin, tf }: { forecast: Forecast; coin: Coin; tf: AnalysisTimeframe }) {
  const { exam } = f;
  const span = duration(FORECAST.horizon * INTERVAL_MS[tf]);
  return (
    <div className="border-t border-line p-3 text-sm">
      <h3 className="font-semibold">Buradan nereye gidebilir?</h3>
      <p className="mt-1 text-muted">
        Geçmişte şu ana en çok benzeyen {f.matches} an bulundu. {span} sonra {f.rose} tanesinde fiyat yükselmiş,{" "}
        {f.matches - f.rose} tanesinde düşmüş.
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-2">
        {f.up && (
          <div>
            <dt className="text-xs text-muted">Yükselirse, yaklaşık</dt>
            <dd className="num font-semibold text-up">{price(f.up.at(-1)!, coin.decimals)}</dd>
          </div>
        )}
        {f.down && (
          <div>
            <dt className="text-xs text-muted">Düşerse, yaklaşık</dt>
            <dd className="num font-semibold text-down">{price(f.down.at(-1)!, coin.decimals)}</dd>
          </div>
        )}
      </dl>
      <p className="mt-2">
        Karne, son {exam.days} deneme: fiyat gri aralıkta {exam.inside} kez kaldı ({share(exam.inside / exam.days)}). Yönü{" "}
        {exam.direction} kez bildi ({share(exam.direction / exam.days)}).{" "}
        <span className={exam.proven ? "text-up" : "text-warn"}>
          {exam.proven ? "Yön sonucu şans payını aşıyor." : "Yön için yazı turadan iyi olduğu kanıtlanmadı."}
        </span>
      </p>
    </div>
  );
}

/** Two days: far enough to plan for, near enough not to become background noise. */
const WARN_MS = 2 * 86_400_000;

function ReleaseWarning() {
  const now = useNow();
  // Stays for an hour after the release, while the price is still jumpy.
  const soon = now ? RELEASES.filter((r) => r.time > now - 3_600_000 && r.time < now + WARN_MS) : [];
  return soon.map(({ kind, time }) => (
    <p key={time} role="status" className="border-b border-line bg-warn/10 px-3 py-2 text-sm">
      <strong className="text-warn">
        {eventTime(time)}: {RELEASE_INFO[kind].name}.
      </strong>{" "}
      Geçmişte bu saatte fiyat normalin yaklaşık {RELEASE_INFO[kind].typical.toLocaleString("tr")} katı oynadı. Yakın stoplar
      kolayca çalışabilir.
    </p>
  ));
}

/** Remount with a key when the timeframe changes. */
export function LearnPanel({ coin, tf }: { coin: Coin; tf: AnalysisTimeframe }) {
  const { data, error } = useLearned([coin], tf)[coin.id];
  const best = data && lean(data);
  return (
    <Panel title="Öğrenen öneri" note={`${tf}, tahmini`} action={<HowItLearns />}>
      <ReleaseWarning />
      {error && (
        <Message error>
          Geçmiş veri {data ? "güncellenemedi" : "yüklenemedi"}: {error} Yeniden deneniyor.
        </Message>
      )}
      {data === undefined ? (
        !error && <Message>Coinin geçmişinden öğreniliyor…</Message>
      ) : data === null ? (
        <Message>Bu coinin geçmişi öğrenmek için çok kısa.</Message>
      ) : (
        <>
          <div className="p-3">
            <h3 className="text-sm font-semibold">Fiyat büyük ihtimalle nerede olur?</h3>
            <table className="mt-1 w-full text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-1 text-left font-normal">Süre</th>
                  <th className="text-right font-normal">{share(LEARN.coverage)} ihtimalli aralık</th>
                  <th className="text-right font-normal">Sınavda</th>
                </tr>
              </thead>
              <tbody>
                {data.ranges.map((r) => (
                  <tr key={r.candles} className="border-t border-line">
                    <td className="py-1.5">{duration(r.candles * INTERVAL_MS[tf])}</td>
                    <td className="num text-right">
                      {price(r.low, coin.decimals)} – {price(r.high, coin.decimals)}
                    </td>
                    <td className="num text-right text-muted">{share(r.held)} tuttu</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.ranges.some((r) => r.model) && (
              <p className="mt-1 text-xs text-muted">
                {data.ranges
                  .filter((r) => r.model)
                  .map((r) => duration(r.candles * INTERVAL_MS[tf]))
                  .join(" ve ")}{" "}
                aralığını, sınavı geçen öğrenen model hesapladı.
              </p>
            )}
          </div>
          {data.forecast && <ForecastSection forecast={data.forecast} coin={coin} tf={tf} />}
          <p className="border-t border-line p-3 text-sm">
            {!best
              ? "Model şu an iki yönde de girişe değer bir durum görmüyor."
              : best.exam.proven
                ? `Model ${best.side} tarafını öne çıkarıyor ve bu yön sınavda işe yaradı.`
                : `Model hafifçe ${best.side} tarafına bakıyor, ama bu yönde işe yaradığı kanıtlanmadı. Tek başına işlem sebebi olmasın.`}
          </p>
          <ul>
            {[data.plans.long, data.plans.short].map((p) => (
              <PlanCard key={p.side} plan={p} coin={coin} tf={tf} asOf={data.asOf} />
            ))}
          </ul>
          <p className="border-t border-line p-3 text-xs text-muted">
            {day(data.from)} tarihinden beri {data.samples.toLocaleString("en-US")} mumdan öğrenildi, sınav {day(data.examFrom)}{" "}
            sonrasıyla yapıldı. Geçmiş sonuç geleceği garanti etmez, yatırım tavsiyesi değildir.
          </p>
        </>
      )}
    </Panel>
  );
}

const TF = "1h";
/** More would cost too many Binance requests. */
const MOST = 8;

/** One learned line per watched coin. */
export function LearnedWatchlist() {
  const ids = useStore(watchlist);
  const { byId } = useStore(coins);
  const list = ids.flatMap((id) => byId.get(id) ?? []).slice(0, MOST);
  const results = useLearned(list, TF);
  const horizon = LEARN.horizons[0];
  return (
    <Panel title="Takip listen için öğrenen öneriler" note={`${TF}, tahmini`} action={<HowItLearns />}>
      {!list.length ? (
        <Message>{ids.length ? "Coinler yükleniyor…" : "Takip listen boş."}</Message>
      ) : (
        <ul>
          {list.map((coin) => {
            const { data, error } = results[coin.id];
            const best = data && lean(data);
            const r = data?.ranges[0];
            return (
              <li key={coin.id} className="border-b border-line last:border-0">
                <Link
                  href={`/coin/${encodeURIComponent(coin.id)}`}
                  className="flex min-h-12 flex-wrap items-center gap-x-4 px-3 py-2 text-sm hover:bg-raised/50"
                >
                  <span className="w-16 truncate font-semibold">{coin.base}</span>
                  {data && r ? (
                    <>
                      <span className="min-w-56 flex-1">
                        <span className="text-muted">{duration(horizon * INTERVAL_MS[TF])} sonra: </span>
                        <span className="num">
                          {price(r.low, coin.decimals)} – {price(r.high, coin.decimals)}
                        </span>
                      </span>
                      <span className="text-xs">
                        {best ? (
                          <>
                            <span className={best.side === "long" ? "text-up" : "text-down"}>{NAME[best.side]} eğilimi</span>{" "}
                            <span className={best.exam.proven ? "text-up" : "text-warn"}>
                              {best.exam.proven ? "kanıtlandı" : "kanıtlanmadı"}
                            </span>
                          </>
                        ) : (
                          <span className="text-muted">Belirgin yön yok</span>
                        )}
                      </span>
                    </>
                  ) : (
                    <span className={error ? "text-warn" : "text-muted"}>
                      {error ? `${error} Yeniden deneniyor.` : data === null ? "Geçmişi çok kısa." : "Öğreniliyor…"}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className="border-t border-line p-3 text-xs text-muted">
        Fiyatın {share(LEARN.coverage)} ihtimalle kalacağı aralık. Coine basınca yaklaşık giriş, hedef ve stop açılır.
        {ids.length > MOST && ` Listedeki ilk ${MOST} coin gösterilir.`} Yatırım tavsiyesi değildir.
      </p>
    </Panel>
  );
}
