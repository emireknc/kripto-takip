"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

// An explanation, not data: everything here is fixed and labelled as an example.
const CANDLES: [open: number, close: number, low: number, high: number][] = [
  [150, 158, 164, 146], [158, 152, 162, 148], [152, 160, 166, 149], [160, 148, 163, 144], [148, 120, 151, 112],
  [120, 92, 124, 78], [92, 104, 110, 86], [104, 112, 118, 98], [112, 106, 117, 101], [106, 114, 120, 103],
  [114, 108, 118, 104], [108, 111, 117, 103], [111, 102, 114, 98], [102, 105, 110, 97], [105, 96, 108, 92],
  [96, 99, 104, 91], [99, 90, 102, 86], [90, 93, 97, 85],
];
const LATER: typeof CANDLES = [[93, 100, 104, 90], [100, 97, 105, 93], [97, 84, 99, 80], [84, 70, 87, 64], [70, 56, 73, 50]];
const ENTRY = 96;
const TARGET = 56;
const STOP = 136;

const TITLES = ["Kutunu çiz", "Kart riskini gösterir", "Onayla", "Site takip eder", "Zamanla seni tanır"];

function DemoChart({ step }: { step: number }) {
  const candles = step >= 3 ? [...CANDLES, ...LATER] : CANDLES;
  return (
    <svg viewBox="0 0 360 200" role="img" aria-label="Örnek grafik: long kutusu, trend çizgisi ve likidasyon bölgeleri" className="w-full">
      {step >= 1 && (
        <g>
          <rect x="0" y="34" width="360" height="8" className="fill-accent/30" />
          <text x="6" y="30" className="fill-accent text-[9px]">
            Short likidasyonları (tahmini)
          </text>
          <rect x="0" y="176" width="360" height="8" className="fill-warn/30" />
          <text x="6" y="195" className="fill-warn text-[9px]">
            Long likidasyonları (tahmini)
          </text>
        </g>
      )}
      <rect x="218" y={TARGET} width="100" height={ENTRY - TARGET} className="fill-up/20" />
      <rect x="218" y={ENTRY} width="100" height={STOP - ENTRY} className="fill-down/20" />
      <line x1="85" y1="129" x2="245" y2="98" className="stroke-accent" strokeWidth="1.5" />
      {candles.map(([open, close, low, high], i) => {
        const up = close < open;
        const x = 12 + i * 13;
        return (
          <g key={i} className={up ? "fill-up stroke-up" : "fill-down stroke-down"}>
            <line x1={x} x2={x} y1={high} y2={low} strokeWidth="1" />
            <rect x={x - 4} width="8" y={Math.min(open, close)} height={Math.max(1, Math.abs(open - close))} stroke="none" />
          </g>
        );
      })}
      {(
        [
          [TARGET, "Hedef", "fill-up"],
          [ENTRY, "Giriş", "fill-ink"],
          [STOP, "Stop", "fill-down"],
        ] as const
      ).map(([y, label, tone]) => (
        <text key={label} x="323" y={y + 3} className={`${tone} text-[10px] font-semibold`}>
          {label}
        </text>
      ))}
    </svg>
  );
}

const Box = ({ children }: { children: ReactNode }) => (
  <div className="rounded-lg border border-line bg-bg p-3 text-sm">{children}</div>
);

/** What the site can say after this many results. */
function Learning() {
  const [count, setCount] = useState(5);
  const stages: [from: number, title: string, text: string, ready: boolean][] = [
    [0, "Henüz bir şey söyleyemez", "Az işlemle çıkan sonuç şans olabilir. Panel yine riskini gösterir.", true],
    [10, "İlk özet", "Kaçını kazandın, işlem başına ortalama ne oldu, long mu short mu daha iyi gitti.", true],
    [50, "Alışkanlıkların", "Örnek: “Gece açtığın işlemler kaybettiriyor.” Coin, saat ve çizime göre, her birinde en az 10 sonuç olunca.", true],
    [
      300,
      "Senin yöntemin",
      "İşaretlediğin yerler rastgele yerlerden iyi tutuyor mu, ölçeriz. Tutuyorsa diğer coinlerde de benzerlerini aratırız. Bu adım henüz yapılmadı, işe yarayacağı da garanti değil.",
      false,
    ],
  ];
  return (
    <div className="space-y-2">
      <label className="block text-sm">
        Sonuçlanan işlem sayısı: <strong className="num">{count}</strong>
        <input
          type="range"
          min="0"
          max="400"
          step="5"
          value={count}
          onChange={(e) => setCount(+e.target.value)}
          className="mt-1 block h-9 w-full cursor-pointer accent-accent"
        />
      </label>
      <ul className="space-y-2">
        {stages.map(([from, title, text, ready]) => (
          <li key={title} className={`rounded-lg border p-3 text-sm ${count >= from ? "border-accent" : "border-line opacity-60"}`}>
            <p className="font-semibold">
              {count >= from ? "✓ " : ""}
              {title} <span className="font-normal text-muted">{from ? `yaklaşık ${from} sonuç` : "başlangıç"}</span>
              {!ready && <span className="font-normal text-warn"> · planlanıyor</span>}
            </p>
            <p className="mt-1 text-muted">{text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

const TEXT: ReactNode[] = [
  <p key="0">
    CoinGlass Legend’da her zamanki gibi çalışırsın. Long veya Short kutusunu çizdiğin an eklenti giriş, hedef ve stop fiyatını
    kendisi okur. Bir şey yazmana gerek yok.
  </p>,
  <div key="1" className="space-y-2">
    <p>İmlecin yanında küçük bir kart açılır. Örneğin:</p>
    <Box>
      <p className="flex justify-between">
        <span className="text-muted">1 saatte stopa değme</span> <strong>%35</strong>
      </p>
      <p className="flex justify-between">
        <span className="text-muted">2 saatte stopa değme</span> <strong>%50</strong>
      </p>
      <p className="flex justify-between">
        <span className="text-muted">4 saatte stopa değme</span> <strong>%64</strong>
      </p>
      <p className="mt-2 text-warn">Stop yakın: yön doğru olsa bile stop çalışabilir.</p>
    </Box>
    <p>
      “Tüm paneli aç”a basarsan en yoğun likidasyon bölgeleri, coinin haberleri ve destek ya da dirençte duran diğer coinler var. Long ya da short
      işareti de çıkar ama yazı turadan pek farklı değil; son karar senin.
    </p>
  </div>,
  <div key="2" className="space-y-2">
    <p>İşlemi gerçekten açtıysan karttaki “Günlüğe ekle”ye bas, bitti. Fiyatları elle yazmazsın. Basmadığın hiçbir çizim kaydedilmez, yanlış çizersen silip yeniden çiz.</p>
    <Box>
      <span className="block rounded bg-accent/20 p-2 text-center font-semibold text-accent">✓ Günlüğe eklendi</span>
      <p className="mt-2 text-muted">
        Kaydedilen: giriş, hedef, stop, kaldıraç, diğer çizgilerin yeri, o anki likidasyon bölgeleri ve haber havası.
      </p>
    </Box>
    <p>Kaybettiklerini de ekle. Yalnızca kazandıklarını eklersen site yanlış şey öğrenir.</p>
  </div>,
  <div key="3" className="space-y-2">
    <p>Bilgisayarı kapatsan da site fiyatı izler. Hedefe mi, stopa mı önce geldiğini yaklaşık bir saat içinde kendisi yazar.</p>
    <Box>
      <p className="flex justify-between">
        <span>
          <strong>BTC</strong> <span className="text-up">Long</span>
        </span>
        <span className="text-up">Hedef</span>
      </p>
      <p className="text-muted">Örnek sonuç. Gerçekte stop da olabilir.</p>
    </Box>
    <p>Erken çıkarsan “Kapattım”a basıp çıkış fiyatını yaz. Site senin yerine işlem açmaz, kapatmaz.</p>
  </div>,
  <Learning key="4" />,
];

/** Walks through the extension step by step. */
export function ExtensionDemo() {
  const [step, setStep] = useState(0);
  const last = step === TITLES.length - 1;
  return (
    <div className="mx-auto max-w-4xl space-y-3">
      <h1 className="text-lg font-bold">Eklenti nasıl çalışıyor?</h1>
      <ol className="flex flex-wrap gap-1">
        {TITLES.map((t, i) => (
          <li key={t}>
            <button onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined} aria-pressed={i === step} className="chip">
              {i + 1}. {t}
            </button>
          </li>
        ))}
      </ol>
      <div className="grid gap-3 md:grid-cols-2 md:items-start">
        <figure className="rounded-lg border border-line bg-panel p-3">
          <DemoChart step={step} />
          <figcaption className="mt-2 text-xs text-warn">Örnek çizim ve rakamlar, gerçek piyasa verisi değil.</figcaption>
        </figure>
        <section aria-live="polite" className="rounded-lg border border-line bg-panel p-3">
          <h2 className="mb-2 font-semibold">
            {step + 1}. {TITLES[step]}
          </h2>
          {TEXT[step]}
        </section>
      </div>
      <div className="flex justify-between gap-2">
        <button onClick={() => setStep(step - 1)} disabled={step === 0} className="btn px-4 disabled:opacity-40">
          Geri
        </button>
        {last ? (
          <Link href="/eklenti" className="btn flex items-center bg-accent/20 px-4 text-accent">
            Eklentiyi kur
          </Link>
        ) : (
          <button onClick={() => setStep(step + 1)} className="btn bg-accent/20 px-4 text-accent">
            Devam
          </button>
        )}
      </div>
      <p className="text-xs text-muted">Kâr garantisi yoktur, yatırım tavsiyesi değildir.</p>
    </div>
  );
}
