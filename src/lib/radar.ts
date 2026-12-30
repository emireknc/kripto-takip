import type { Lang } from "./lang";
import { EVENTS } from "./events";
import { figuresOf, loadActual, loadWeek, surprise, type Figure, type WeekEntry } from "./figures";
import { isGeneral } from "./news/general";
import { mentions } from "./news/match";
import type { NewsItem, Sentiment } from "./news/types";
import { RELEASE_INFO, RELEASES, type ReleaseKind } from "./releases";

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

/** Turkish and English. The server answers both languages at once, so it never uses the visitor's `language`. */
type Both = [tr: string, en: string];
const pick = (lang: Lang, [tr, en]: Both) => (lang === "en" ? en : tr);

const DAY = 86_400_000;
/** How long after its day a mark stays: published figures and news about a day, and other news. */
export const KEEP = { release: 7 * DAY, news: 3 * DAY };
const MOST_NEWS = 30;

/** Other US dates the weekly calendar calls important. Names it does not know stay as they are. */
const NAMES: [RegExp, tr: string, en: string][] = [
  [/^FOMC Meeting Minutes/, "Fed toplantı tutanakları", "Fed meeting minutes"],
  [/^FOMC Statement|^FOMC Economic Projections|^FOMC Press Conference/, "Fed açıklaması", "Fed statement"],
  [/^Fed Chair/, "Fed başkanı konuşuyor", "Fed chair speaks"],
  [/PCE Price Index/, "ABD PCE enflasyonu", "US PCE inflation"],
  [/PPI/, "ABD üretici enflasyonu (ÜFE)", "US producer inflation (PPI)"],
  [/GDP/, "ABD büyüme verisi (GSYİH)", "US growth (GDP)"],
  [/Retail Sales/, "ABD perakende satışları", "US retail sales"],
  [/^Unemployment Claims/, "ABD işsizlik başvuruları", "US jobless claims"],
  [/^ADP/, "ABD özel sektör istihdamı (ADP)", "US private jobs (ADP)"],
  [/^JOLTS/, "ABD açık iş sayısı (JOLTS)", "US job openings (JOLTS)"],
  [/^ISM Manufacturing/, "ABD imalat endeksi (ISM)", "US manufacturing index (ISM)"],
  [/^ISM Services/, "ABD hizmet endeksi (ISM)", "US services index (ISM)"],
];

/**
 * News that published event studies found to move the coin it is about, strongest first (README). `down` where the
 * studies agree on the side. Used when the AI model has not seen the news.
 */
const EVENTS_OF_A_COIN: { match: RegExp; note: Both; down?: true }[] = [
  {
    match: /\b(hacked|hack|exploit(ed)?|drained|flash loan|private keys? compromised|pauses withdrawals)\b/i,
    note: ["Saldırı haberleri geçmişte ilgili coini ilk saatlerde sert düşürdü.", "In the past, news of an attack pushed the coin down hard in the first hours."],
    down: true,
  },
  {
    match: /\b(delist(s|ed|ing)?|cease trading|removes trading pairs?|monitoring tag)\b/i,
    note: ["Borsadan çıkarılma haberleri geçmişte çoğunlukla düşüş getirdi.", "In the past, news of a delisting mostly brought a fall."],
    down: true,
  },
  {
    match: /\b(token|cliff) unlocks?\b|\bvesting\b/i,
    note: ["Kilit açılışlarında satış baskısı sık görülür, ama çoğu zaman önceden fiyata girer.", "Unlocks often bring selling, but it is usually in the price beforehand."],
    down: true,
  },
  { match: /\b(will list|lists|listing|new trading pair)\b/i, note: ["Listeleme haberleri ilk gün yükseltebilir, sonra sık sık geri alınır.", "A listing can lift the price on the first day; it is often given back later."] },
  { match: /\b(sec|cftc|doj)\b.*\b(sues?|charges?|settle\w*|approv\w*|reject\w*)\b/i, note: ["Resmî karar ya da dava, ilgili coini sert oynatabilir.", "An official decision or lawsuit can move the coin sharply."] },
];
const eventOf = (n: NewsItem) => EVENTS_OF_A_COIN.find((e) => e.match.test(n.title));

const RULE: Record<ReleaseKind, Both> = {
  cpi: ["Beklenenden düşük gelirse coinleri yükseltebilir, yüksek gelirse düşürebilir.", "Lower than expected can lift coins, higher can push them down."],
  fomc: ["Faiz beklenenden düşük gelirse coinleri yükseltebilir, yüksek gelirse düşürebilir; ama geçmişte tersi de sık oldu.", "A lower rate than expected can lift coins, a higher one can push them down; but the opposite also happened often."],
  jobs: ["İki yöne de sert hareket yaratabilir, yönü önceden belli olmaz.", "Can cause a sharp move either way; the side is not known beforehand."],
};
const RESULT: Record<Sentiment, Both> = {
  up: ["Beklenenden düşük geldi, bu genelde coinleri destekler.", "Lower than expected, which usually supports coins."],
  down: ["Beklenenden yüksek geldi, bu genelde coinlere satış getirir.", "Higher than expected, which usually brings selling."],
  neutral: ["Beklentiye yakın geldi ya da iki yöne de okunabilir.", "Close to what was expected, or can be read either way."],
};

export async function releaseMarks(now: number, week: WeekEntry[], actual = loadActual, lang: Lang = "tr"): Promise<Mark[]> {
  const own = await Promise.all(
    RELEASES.filter((r) => r.time > now - KEEP.release).map(async ({ kind, time }): Promise<Mark> => {
      const near = week.filter((e) => Math.abs(Date.parse(e.date) - time) < 3_600_000);
      const result = time <= now ? await actual(kind, time, now).catch(() => ({})) : {};
      const figures = figuresOf(kind, near, result, lang);
      const effect = surprise(kind, figures);
      const { name, typical } = RELEASE_INFO[kind];
      const size = pick(lang, [
        `Geçmişte o saatte fiyat normalin ${String(typical).replace(".", ",")} katı oynadı.`,
        `In the past the price moved ${typical} times its usual size in that hour.`,
      ]);
      return {
        id: `${kind}-${time}`,
        time,
        title: pick(lang, name),
        effect: effect ?? "open",
        note: `${pick(lang, effect ? RESULT[effect] : RULE[kind])} ${size}`,
        source: pick(lang, ["resmî takvim", "official calendar"]),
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
    const known = NAMES.find(([re]) => re.test(e.title));
    const title = known ? pick(lang, [known[1], known[2]]) : e.title;
    const id = `week-${time}-${title}`;
    const figure = (e.forecast || e.previous) && { name: e.title, expected: e.forecast || undefined, previous: e.previous || undefined };
    const mark = others.get(id) ?? {
      id,
      time,
      title,
      effect: "open" as const,
      note: pick(lang, ["Önemli ABD verisi. İki yöne de sert hareket yaratabilir.", "An important US figure. It can cause a sharp move either way."]),
      source: "Forex Factory",
      url: "https://www.forexfactory.com/calendar",
    };
    others.set(id, { ...mark, ...(figure && { figures: [...(mark.figures ?? []), figure] }) });
  }
  return [...own, ...others.values()];
}

const UNREAD: Both = ["Haber İngilizce, etkisi henüz yorumlanmadı.", "Its effect has not been read yet."];

function noteOf(n: NewsItem, event: Both | undefined, lang: Lang): string {
  if (!n.ai) return pick(lang, event ?? UNREAD);
  return pick(lang, [n.ai.reason, n.ai.reasonEn || "The AI model gave its reason only in Turkish."]);
}

/** News about the given coins, or about the US economy, that can move a price. */
export function newsMarks(items: NewsItem[], bases: string[], now: number, lang: Lang = "tr"): Mark[] {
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
        title: (lang === "tr" && n.ai?.title) || n.title,
        effect: n.ai ? n.sentiment : event?.down ? "down" : "unread",
        note: noteOf(n, event?.note, lang),
        source: n.source,
        url: n.url,
        ...(n.ai && { ai: true }),
      };
    });
}

export async function loadRadar(items: NewsItem[], bases: string[], now = Date.now(), lang: Lang = "tr"): Promise<Mark[]> {
  const week = await loadWeek().catch((e) => {
    console.error(e);
    return [];
  });
  return [...(await releaseMarks(now, week, undefined, lang)), ...newsMarks(items, bases, now, lang)].sort((a, b) => a.time - b.time);
}
