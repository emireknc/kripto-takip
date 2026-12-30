"use client";

import Link from "next/link";
import { FORECAST, LEARN } from "@/config/analysis";
import type { AnalysisTimeframe } from "@/lib/analysis";
import { duration } from "@/lib/drawings";
import { day, eventTime, pct, price } from "@/lib/format";
import type { Forecast } from "@/lib/forecast";
import { lessons } from "@/lib/journal";
import { say } from "@/lib/lang";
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

const share = (v: number) => pct(Math.round(v * 100));
const signedR = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}R`;
const NAME = { long: "Long", short: "Short" } as const;

/** The side the model leans to, only when it is above break-even. */
function lean(l: Learned): Plan | null {
  const [best] = [l.plans.long, l.plans.short].sort((a, b) => b.probability - b.breakEven - (a.probability - a.breakEven));
  return best.probability > best.breakEven ? best : null;
}

const HowItLearns = () => (
  <Info label={say("Site bunu nasıl öğreniyor?", "How does the site learn this?")}>
    <p>
      {say(
        `Coinin son ${LEARN.candles.toLocaleString("en-US")} mumuna bakar. Her mumda “buradan girilseydi önce hedef mi, stop mu gelirdi?” sorusunun cevabını öğrenir. Her mum kapanışında yeniden öğrenir.`,
        `It looks at the coin’s last ${LEARN.candles.toLocaleString("en-US")} candles. For each one it learns the answer to “entering here, would the target or the stop have come first?”. It learns again at every candle close.`,
      )}
    </p>
    <p>
      {say(
        `Eski ${share(LEARN.trainShare)} ile öğrenir, kalan yeni kısımla sınanır. Sınav dönemini öğrenirken hiç görmez. “Kanıtlandı” yazması için sonucun şans payını aşması gerekir.`,
        `It learns from the older ${share(LEARN.trainShare)} and is tested on the newer rest, which it never sees while learning. “Proven” needs a result beyond what luck allows.`,
      )}
    </p>
    <p>
      {say(
        `Hedef ${LEARN.targetAtr}, stop ${LEARN.stopAtr} ortalama mum boyu (ATR) uzaklıktadır. Komisyon dahildir; funding ve fiyat kayması dahil değildir. R, riske attığın tutardır.`,
        `The target is ${LEARN.targetAtr} and the stop ${LEARN.stopAtr} average candles (ATR) away. Fees are included; funding and slippage are not. R is the amount you risk.`,
      )}
    </p>
    <p>
      {say(
        "Aralık, coinin son günlerde ne kadar oynadığına göre daralır veya genişler. 1h ve üstünde günün saatini ve hafta sonunu da öğrenir.",
        "The range narrows or widens with how much the coin moved in recent days. From 1h up it also learns the hour of the day and the weekend.",
      )}
    </p>
    <p>
      {say(
        "ABD enflasyonu, istihdamı ve Fed faiz kararı aralığın içine düşüyorsa aralık buna göre genişler (1d hariç). 5m grafikte bu saatlerde aralık yine de sık aşılır.",
        "When US inflation, jobs or a Fed rate decision falls inside the range, it widens for that (except on 1d). On the 5m chart it is still often broken at those hours.",
      )}
    </p>
    <p>
      {say(
        "Grafikteki kesikli çizgiler, geçmişte şu ana en çok benzeyen anlardan sonra yükselenlerin ve düşenlerin orta değeridir. Fiyat bu çizgiyi adım adım izlemez.",
        "The dashed lines on the site’s chart are the middle of what rose and what fell after the most similar moments in the past. The price does not follow them step by step.",
      )}
    </p>
    <p>
      {say(
        "Haberler modele girmez: denemede tahmini belirgin iyileştirmedi. Haberlerin etkisi işlem günlüğünde izlenir.",
        "News is not part of the model: in a test it did not clearly improve the estimate. Its effect is followed in the trade journal.",
      )}
    </p>
  </Info>
);

type PlanProps = { plan: Plan; coin: Coin; tf: AnalysisTimeframe; asOf: number; framed?: boolean };

/** `framed`: inside the extension, where the site's own chart cannot be seen. */
function PlanCard({ plan, coin, tf, asOf, framed }: PlanProps) {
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
        <strong className={plan.side === "long" ? "text-up" : "text-down"}>
          {say(`${NAME[plan.side]} girilirse`, `If you go ${plan.side}`)}
        </strong>
        <span className={`text-xs font-semibold ${exam.proven ? "text-up" : "text-warn"}`}>
          {exam.proven ? say("Sınavda kanıtlandı", "Proven in the test") : say("Kanıtlanmadı", "Not proven")}
        </span>
        {!framed && (
          <button onClick={draw} className="chip ml-auto text-accent">
            Grafiğe çiz
          </button>
        )}
      </div>
      <dl className="mt-1 grid grid-cols-3 gap-2">
        {(
          [
            [say("Giriş", "Entry"), plan.entry, ""],
            [say("Hedef", "Target"), plan.target, "text-up"],
            ["Stop", plan.stop, "text-down"],
          ] as const
        ).map(([label, value, tone]) => (
          <div key={label}>
            <dt className="text-xs text-muted">
              {label} {say("(yaklaşık)", "(about)")}
            </dt>
            <dd className={`num font-semibold ${tone}`}>{price(value, coin.decimals)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-muted">
        {say(
          `Hedefin stoptan önce gelme ihtimali tahmini ${share(plan.probability)}. Komisyonla başa baş için en az ${share(plan.breakEven)} gerekir.`,
          `Estimated chance that the target comes before the stop: ${share(plan.probability)}. Breaking even after fees needs at least ${share(plan.breakEven)}.`,
        )}
      </p>
      <p className="mt-1 text-muted">
        {exam.trades
          ? say(
              `Sınavda ${exam.trades} işlem çıktı, ${share(exam.winRate!)} kazandı, işlem başına ortalama ${signedR(exam.averageR!)}.`,
              `The test had ${exam.trades} trades, ${share(exam.winRate!)} won, ${signedR(exam.averageR!)} per trade on average.`,
            )
          : say("Sınav döneminde bu yönde hiç işlem çıkmadı.", "The test period had no trades on this side.")}
      </p>
      {mine && (
        <p className="mt-1">
          {say(
            `Senin ${plan.side} işlemlerin: ${mine.trades} sonuç, ${share(mine.winRate)} kazandı, ortalama ${signedR(mine.averageR)}.`,
            `Your ${plan.side} trades: ${mine.trades} results, ${share(mine.winRate)} won, ${signedR(mine.averageR)} on average.`,
          )}
        </p>
      )}
      {inTheWay.length > 0 && (
        <p className="mt-1">
          {say("Hedefe giderken senin çizgilerin var", "Your own lines on the way to the target")}: {inTheWay.join(", ")}.
        </p>
      )}
    </li>
  );
}

/** Both ways the price could go, and how earlier forecasts of this kind turned out. */
function ForecastSection({ forecast: f, coin, tf }: { forecast: Forecast; coin: Coin; tf: AnalysisTimeframe }) {
  const { exam } = f;
  const span = duration(FORECAST.horizon * INTERVAL_MS[tf]);
  return (
    <div className="border-t border-line p-3 text-sm">
      <h3 className="font-semibold">{say("Buradan nereye gidebilir?", "Where can it go from here?")}</h3>
      <p className="mt-1 text-muted">
        {say(
          `Geçmişte şu ana en çok benzeyen ${f.matches} an bulundu. ${span} sonra ${f.rose} tanesinde fiyat yükselmiş, ${f.matches - f.rose} tanesinde düşmüş.`,
          `The ${f.matches} most similar moments in the past: ${span} later the price was higher in ${f.rose} and lower in ${f.matches - f.rose}.`,
        )}
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-2">
        {f.up && (
          <div>
            <dt className="text-xs text-muted">{say("Yükselirse, yaklaşık", "If it rises, about")}</dt>
            <dd className="num font-semibold text-up">{price(f.up.at(-1)!, coin.decimals)}</dd>
          </div>
        )}
        {f.down && (
          <div>
            <dt className="text-xs text-muted">{say("Düşerse, yaklaşık", "If it falls, about")}</dt>
            <dd className="num font-semibold text-down">{price(f.down.at(-1)!, coin.decimals)}</dd>
          </div>
        )}
      </dl>
      <p className="mt-2">
        {say(
          `Karne, son ${exam.days} deneme: fiyat gri aralıkta ${exam.inside} kez kaldı (${share(exam.inside / exam.days)}). Yönü ${exam.direction} kez bildi (${share(exam.direction / exam.days)}). `,
          `Record of the last ${exam.days} tries: the price stayed in the range ${exam.inside} times (${share(exam.inside / exam.days)}). The side was right ${exam.direction} times (${share(exam.direction / exam.days)}). `,
        )}
        <span className={exam.proven ? "text-up" : "text-warn"}>
          {exam.proven
            ? say("Yön sonucu şans payını aşıyor.", "Its side results are beyond luck.")
            : say("Yön için yazı turadan iyi olduğu kanıtlanmadı.", "For the side, it is not proven better than a coin toss.")}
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
        {eventTime(time)}: {say(...RELEASE_INFO[kind].name)}.
      </strong>{" "}
      {say(
        `Geçmişte bu saatte fiyat normalin yaklaşık ${RELEASE_INFO[kind].typical.toLocaleString("tr")} katı oynadı. Yakın stoplar kolayca çalışabilir.`,
        `In the past the price moved about ${RELEASE_INFO[kind].typical} times its usual size at this hour. Tight stops are easily hit.`,
      )}
    </p>
  ));
}

/** Remount with a key when the timeframe changes. */
export function LearnPanel({ coin, tf, framed }: { coin: Coin; tf: AnalysisTimeframe; framed?: boolean }) {
  const { data, error } = useLearned([coin], tf)[coin.id];
  const best = data && lean(data);
  return (
    <Panel
      title={say("Öğrenen öneri", "Learned estimate")}
      note={`${tf}, ${say("tahmini", "estimate")}`}
      action={<HowItLearns />}
    >
      <ReleaseWarning />
      {error && (
        <Message error>
          {data
            ? say("Geçmiş veri güncellenemedi", "The history could not be updated")
            : say("Geçmiş veri yüklenemedi", "The history could not be loaded")}
          : {error} {say("Yeniden deneniyor.", "Trying again.")}
        </Message>
      )}
      {data === undefined ? (
        !error && <Message>{say("Coinin geçmişinden öğreniliyor…", "Learning from the coin’s past…")}</Message>
      ) : data === null ? (
        <Message>{say("Bu coinin geçmişi öğrenmek için çok kısa.", "This coin’s history is too short to learn from.")}</Message>
      ) : (
        <>
          <div className="p-3">
            <h3 className="text-sm font-semibold">
              {say("Fiyat büyük ihtimalle nerede olur?", "Where will the price most likely be?")}
            </h3>
            <table className="mt-1 w-full text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-1 text-left font-normal">{say("Süre", "Time")}</th>
                  <th className="text-right font-normal">
                    {say(`${share(LEARN.coverage)} ihtimalli aralık`, `Range with ${share(LEARN.coverage)} chance`)}
                  </th>
                  <th className="text-right font-normal">{say("Sınavda", "In the test")}</th>
                </tr>
              </thead>
              <tbody>
                {data.ranges.map((r) => (
                  <tr key={r.candles} className="border-t border-line">
                    <td className="py-1.5">{duration(r.candles * INTERVAL_MS[tf])}</td>
                    <td className="num text-right">
                      {price(r.low, coin.decimals)} – {price(r.high, coin.decimals)}
                    </td>
                    <td className="num text-right text-muted">
                      {share(r.held)} {say("tuttu", "held")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.ranges.some((r) => r.model) && (
              <p className="mt-1 text-xs text-muted">
                {say(
                  "Öğrenen modelin hesapladığı, sınavı geçen aralıklar",
                  "Ranges from the learning model, which passed the test",
                )}
                :{" "}
                {data.ranges
                  .filter((r) => r.model)
                  .map((r) => duration(r.candles * INTERVAL_MS[tf]))
                  .join(", ")}
                .
              </p>
            )}
          </div>
          {data.forecast && <ForecastSection forecast={data.forecast} coin={coin} tf={tf} />}
          <p className="border-t border-line p-3 text-sm">
            {!best
              ? say(
                  "Model şu an iki yönde de girişe değer bir durum görmüyor.",
                  "The model sees no worthwhile entry on either side now.",
                )
              : best.exam.proven
                ? say(
                    `Model ${best.side} tarafını öne çıkarıyor ve bu yön sınavda işe yaradı.`,
                    `The model favours the ${best.side} side, and that side worked in the test.`,
                  )
                : say(
                    `Model hafifçe ${best.side} tarafına bakıyor, ama bu yönde işe yaradığı kanıtlanmadı. Tek başına işlem sebebi olmasın.`,
                    `The model leans slightly ${best.side}, but it is not proven to work on that side. Never a reason to trade on its own.`,
                  )}
          </p>
          <ul>
            {[data.plans.long, data.plans.short].map((p) => (
              <PlanCard key={p.side} plan={p} coin={coin} tf={tf} asOf={data.asOf} framed={framed} />
            ))}
          </ul>
          <p className="border-t border-line p-3 text-xs text-muted">
            {say(
              `${day(data.from)} tarihinden beri ${data.samples.toLocaleString("en-US")} mumdan öğrenildi, sınav ${day(data.examFrom)} sonrasıyla yapıldı. Geçmiş sonuç geleceği garanti etmez, yatırım tavsiyesi değildir.`,
              `Learned from ${data.samples.toLocaleString("en-US")} candles since ${day(data.from)} and tested on those after ${day(data.examFrom)}. Past results guarantee nothing; this is not investment advice.`,
            )}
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
