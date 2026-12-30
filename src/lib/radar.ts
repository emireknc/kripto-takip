import { EVENTS } from "./events";
import { figuresOf, loadActual, loadWeek, surprise, type Figure, type WeekEntry } from "./figures";
import { isGeneral } from "./news/general";
import { mentions } from "./news/match";
import type { NewsItem, Sentiment } from "./news/types";
import { RELEASE_INFO, RELEASES } from "./releases";

/** One mark under the CoinGlass chart. */
export interface Mark {
  id: string;
  /** ms since epoch: when it happens, or when the news came out. */
  time: number;
  /** A day without a known hour. */
  allDay?: boolean;
  title: string;
  /** "open": depends on the number that comes out. "unread": no model has read the news, and its words alone mislead. */
  effect: Sentiment | "open" | "unread";
  note: string;
  source: string;
  url: string;
  figures?: Figure[];
  /** The reading comes from an AI model. */
  ai?: boolean;
}

const DAY = 86_400_000;
/** How long after its day a mark stays: published figures and news about a day, and other news. */
export const KEEP = { release: 7 * DAY, news: 3 * DAY };
const MOST_NEWS = 30;

/** Other US dates the weekly calendar calls important. Names it does not know stay in English. */
const NAMES: [RegExp, string][] = [
  [/^FOMC Meeting Minutes/, "Fed toplantı tutanakları"],
  [/^FOMC Statement|^FOMC Economic Projections|^FOMC Press Conference/, "Fed açıklaması"],
  [/^Fed Chair/, "Fed başkanı konuşuyor"],
  [/PCE Price Index/, "ABD PCE enflasyonu"],
  [/PPI/, "ABD üretici enflasyonu (ÜFE)"],
  [/GDP/, "ABD büyüme verisi (GSYİH)"],
  [/Retail Sales/, "ABD perakende satışları"],
  [/^Unemployment Claims/, "ABD işsizlik başvuruları"],
  [/^ADP/, "ABD özel sektör istihdamı (ADP)"],
  [/^JOLTS/, "ABD açık iş sayısı (JOLTS)"],
  [/^ISM Manufacturing/, "ABD imalat endeksi (ISM)"],
  [/^ISM Services/, "ABD hizmet endeksi (ISM)"],
];

/**
 * News that published event studies found to move the coin it is about, strongest first (README). `down` where the
 * studies agree on the side. Used when the AI model has not seen the news.
 */
const EVENTS_OF_A_COIN: { match: RegExp; note: string; down?: true }[] = [
  {
    match: /\b(hacked|hack|exploit(ed)?|drained|flash loan|private keys? compromised|pauses withdrawals)\b/i,
    note: "Saldırı haberleri geçmişte ilgili coini ilk saatlerde sert düşürdü.",
    down: true,
  },
  {
    match: /\b(delist(s|ed|ing)?|cease trading|removes trading pairs?|monitoring tag)\b/i,
    note: "Borsadan çıkarılma haberleri geçmişte çoğunlukla düşüş getirdi.",
    down: true,
  },
  {
    match: /\b(token|cliff) unlocks?\b|\bvesting\b/i,
    note: "Kilit açılışlarında satış baskısı sık görülür, ama çoğu zaman önceden fiyata girer.",
    down: true,
  },
  { match: /\b(will list|lists|listing|new trading pair)\b/i, note: "Listeleme haberleri ilk gün yükseltebilir, sonra sık sık geri alınır." },
  { match: /\b(sec|cftc|doj)\b.*\b(sues?|charges?|settle\w*|approv\w*|reject\w*)\b/i, note: "Resmî karar ya da dava, ilgili coini sert oynatabilir." },
];
const eventOf = (n: NewsItem) => EVENTS_OF_A_COIN.find((e) => e.match.test(n.title));

const RULE = {
  cpi: "Beklenenden düşük gelirse coinleri yükseltebilir, yüksek gelirse düşürebilir.",
  fomc: "Faiz beklenenden düşük gelirse coinleri yükseltebilir, yüksek gelirse düşürebilir; ama geçmişte tersi de sık oldu.",
  jobs: "İki yöne de sert hareket yaratabilir, yönü önceden belli olmaz.",
};
const RESULT: Record<Sentiment, string> = {
  up: "Beklenenden düşük geldi, bu genelde coinleri destekler.",
  down: "Beklenenden yüksek geldi, bu genelde coinlere satış getirir.",
  neutral: "Beklentiye yakın geldi ya da iki yöne de okunabilir.",
};

export async function releaseMarks(now: number, week: WeekEntry[], actual = loadActual): Promise<Mark[]> {
  const own = await Promise.all(
    RELEASES.filter((r) => r.time > now - KEEP.release).map(async ({ kind, time }): Promise<Mark> => {
      const near = week.filter((e) => Math.abs(Date.parse(e.date) - time) < 3_600_000);
      const result = time <= now ? await actual(kind, time, now).catch(() => ({})) : {};
      const figures = figuresOf(kind, near, result);
      const effect = surprise(kind, figures);
      const { name, typical } = RELEASE_INFO[kind];
      const size = `Geçmişte o saatte fiyat normalin ${String(typical).replace(".", ",")} katı oynadı.`;
      return {
        id: `${kind}-${time}`,
        time,
        title: name,
        effect: effect ?? "open",
        note: `${effect ? RESULT[effect] : RULE[kind]} ${size}`,
        source: "resmî takvim",
        url: EVENTS.find((e) => e.time === time)?.source ?? "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
        ...(figures.length && { figures }),
      };
    }),
  );
  // Several numbers of one release share a mark; those of the releases above are already there.
  const others = new Map<string, Mark>();
  for (const e of week) {
    const time = Date.parse(e.date);
    if (e.country !== "USD" || e.impact !== "High" || !Number.isFinite(time)) continue;
    if (RELEASES.some((r) => Math.abs(r.time - time) < 3_600_000)) continue;
    const title = NAMES.find(([re]) => re.test(e.title))?.[1] ?? e.title;
    const id = `week-${time}-${title}`;
    const figure = (e.forecast || e.previous) && { name: e.title, expected: e.forecast || undefined, previous: e.previous || undefined };
    const mark = others.get(id) ?? {
      id,
      time,
      title,
      effect: "open" as const,
      note: "Önemli ABD verisi. İki yöne de sert hareket yaratabilir.",
      source: "Forex Factory",
      url: "https://www.forexfactory.com/calendar",
    };
    others.set(id, { ...mark, ...(figure && { figures: [...(mark.figures ?? []), figure] }) });
  }
  return [...own, ...others.values()];
}

/** News about the given coins, or about the US economy, that can move a price. */
export function newsMarks(items: NewsItem[], bases: string[], now: number): Mark[] {
  return items
    .filter((n) => n.time > now - KEEP.news || (n.ai?.when ?? 0) > now - KEEP.release)
    .filter((n) => (n.ai ? n.ai.impact >= 2 : n.sentiment !== "neutral" || !!eventOf(n)))
    .filter((n) => {
      const text = `${n.title} ${n.summary}`;
      return isGeneral(n) || bases.some((b) => mentions(b, text));
    })
    .sort((a, b) => +!!b.ai?.when - +!!a.ai?.when || (b.ai?.impact ?? 0) - (a.ai?.impact ?? 0) || b.time - a.time)
    .slice(0, MOST_NEWS)
    .map((n) => {
      const event = n.ai ? undefined : eventOf(n);
      // News about a day stands on that day, also once it has passed.
      const later = n.ai?.when;
      return {
        id: n.url,
        time: later ?? n.time,
        ...(later && { allDay: true }),
        title: n.ai?.title ?? n.title,
        effect: n.ai ? n.sentiment : event?.down ? "down" : "unread",
        note: n.ai?.reason ?? event?.note ?? "Haber İngilizce, etkisi henüz yorumlanmadı.",
        source: n.source,
        url: n.url,
        ...(n.ai && { ai: true }),
      };
    });
}

export async function loadRadar(items: NewsItem[], bases: string[], now = Date.now()): Promise<Mark[]> {
  const week = await loadWeek().catch((e) => {
    console.error(e);
    return [];
  });
  return [...(await releaseMarks(now, week)), ...newsMarks(items, bases, now)].sort((a, b) => a.time - b.time);
}
