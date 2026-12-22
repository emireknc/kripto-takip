import { mentions } from "./match";
import type { NewsItem, Sentiment } from "./types";

export interface DigestTopic {
  name: string;
  count: number;
  mood: Sentiment;
  /** Possible market effect, in Turkish. A general rule, not a forecast. */
  effect: string;
  headlines: NewsItem[];
}

export interface CoinNews {
  base: string;
  count: number;
  up: number;
  down: number;
  mood: Sentiment;
}

export interface Digest {
  total: number;
  counts: Record<Sentiment, number>;
  mood: Sentiment;
  overview: string;
  topics: DigestTopic[];
  /** Coins from the given list, most mentioned first; coins without news come last. */
  coins: CoinNews[];
}

const DAY = 86_400_000;

/** First match wins, so the more specific topics come first. */
const TOPICS: { name: string; match: RegExp; effect: Record<Sentiment, string> }[] = [
  {
    name: "Güvenlik ve saldırılar",
    match: /\b(hack\w*|exploit\w*|stolen|theft|drain(ed|er)?|phishing|scam\w*|breach\w*|attacker\w*|vulnerabilit\w*)\b/i,
    effect: {
      up: "Kayıpların giderilmesi güveni destekleyebilir, etki çoğunlukla ilgili coinle sınırlı kalır.",
      down: "İlgili coin veya platformda sert satış görülebilir. Büyük olaylar tüm piyasada tedirginlik yaratabilir.",
      neutral: "Etki çoğunlukla ilgili coin veya platformla sınırlı kalır.",
    },
  },
  {
    name: "ETF ve kurumsal alım",
    match:
      /\b(etfs?|inflows?|outflows?|blackrock|fidelity|grayscale|microstrategy|strategy's|treasury (company|firm|holdings)|institution\w*)\b/i,
    effect: {
      up: "Kurumsal talep, özellikle BTC ve ETH tarafında alımları destekleyebilir.",
      down: "Kurumsal çıkışlar, özellikle BTC ve ETH üzerinde satış baskısı yaratabilir.",
      neutral: "Giriş ve çıkış rakamları netleşene kadar etki sınırlı kalabilir.",
    },
  },
  {
    name: "Faiz ve ekonomi",
    match:
      /\b(fed|fomc|powell|interest rates?|rate (cut|hike)s?|inflation|cpi|pce|jobs report|payrolls|tariffs?|treasury yields?|recession|dollar index|central banks?)\b/i,
    effect: {
      up: "Risk iştahı artabilir. Bu tür haberler bütün piyasayı aynı anda hareket ettirebilir.",
      down: "Risk iştahı azalabilir. Bu tür haberler bütün piyasayı aynı anda aşağı çekebilir.",
      neutral: "Veri saatlerinde iki yöne de ani hareket olabilir, takvime bakmak faydalı olur.",
    },
  },
  {
    name: "Düzenleme ve davalar",
    match:
      /\b(sec|cftc|regulat\w*|lawsuit\w*|sues?|sued|court|judge|senate|congress|lawmakers?|bill|legislation|licen[sc]e\w*|mica|sanction\w*|ban(s|ned)?)\b/i,
    effect: {
      up: "Belirsizliğin azalması ilgili coinleri destekleyebilir.",
      down: "Belirsizlik ilgili coinlerde satış baskısı yaratabilir.",
      neutral: "Etki çoğunlukla karar açıklanınca görülür.",
    },
  },
  {
    name: "Borsalar ve listelemeler",
    match: /\b(binance|coinbase|kraken|okx|bybit|upbit|listing|lists|listed|delist\w*|exchanges?)\b/i,
    effect: {
      up: "Listelenen veya öne çıkan coinde kısa süreli sert hareket olabilir.",
      down: "İlgili coin veya borsa token'ında satış ve likidite kaybı görülebilir.",
      neutral: "Etki çoğunlukla ilgili coinle sınırlı kalır.",
    },
  },
  {
    name: "Fiyat ve piyasa",
    match:
      /\b(price|prices|rall(y|ies)|surg\w*|plung\w*|crash\w*|drops?|dropped|falls?|fell|tumbl\w*|jump\w*|soar\w*|bullish|bearish|liquidat\w*|traders?|options|futures|support|resistance|whales?|market)\b/i,
    effect: {
      up: "Yükseliş beklentisi öne çıkıyor. Hareketin bir kısmı fiyata yansımış olabilir.",
      down: "Düşüş beklentisi öne çıkıyor. Hareketin bir kısmı fiyata yansımış olabilir.",
      neutral: "Yorumlar karışık, haberlerden net bir yön çıkmıyor.",
    },
  },
  {
    name: "Ağ ve teknoloji",
    match:
      /\b(upgrade\w*|mainnet|testnet|network|protocol|layer.?2|staking|fork|developers?|defi|stablecoins?|tokeni[sz]\w*|validators?|quantum|ai)\b/i,
    effect: {
      up: "İlgili coine ilgi artabilir. Kısa vadeli fiyat etkisi genelde sınırlıdır.",
      down: "İlgili coinde güven azalabilir. Kısa vadeli etki genelde o coinle sınırlıdır.",
      neutral: "Kısa vadeli fiyat etkisi genelde sınırlıdır.",
    },
  },
];

const OVERVIEW: Record<Sentiment, string> = {
  up: "Haber havası olumlu tarafa kayıyor. Alım isteği artabilir, ama olumlu haberlerden sonra kâr satışı da sık görülür.",
  down: "Haber havası olumsuz tarafa kayıyor. Satış baskısı ve ani düşüşler görülebilir.",
  neutral: "Olumlu ve olumsuz haberler dengeli. Haberlerden tek başına net bir yön çıkmıyor.",
};

const count = (items: NewsItem[], s: Sentiment) => items.filter((n) => n.sentiment === s).length;

/** A side needs a clear lead among labelled news, or small samples would look decisive. */
function moodOf(items: NewsItem[]): Sentiment {
  const [up, down] = [count(items, "up"), count(items, "down")];
  const lead = up - down;
  if (Math.abs(lead) < Math.max(2, (up + down) * 0.25)) return "neutral";
  return lead > 0 ? "up" : "down";
}

/**
 * The single place where the daily summary is written. It follows fixed rules;
 * an AI model can replace the body as long as it returns the same shape.
 */
export function summarizeDay(items: NewsItem[], now: number, bases: string[] = []): Digest {
  const recent = items.filter((n) => n.time > now - DAY && n.time <= now + 3_600_000).sort((a, b) => b.time - a.time);
  const groups = new Map<string, NewsItem[]>();
  for (const n of recent) {
    // The headline decides; summaries mention too many side topics.
    const topic = TOPICS.find((t) => t.match.test(n.title)) ?? TOPICS.find((t) => t.match.test(n.summary));
    if (topic) groups.set(topic.name, [...(groups.get(topic.name) ?? []), n]);
  }
  const mood = moodOf(recent);
  return {
    total: recent.length,
    counts: { up: count(recent, "up"), down: count(recent, "down"), neutral: count(recent, "neutral") },
    mood,
    overview: OVERVIEW[mood],
    topics: TOPICS.flatMap(({ name, effect }) => {
      const list = groups.get(name);
      if (!list) return [];
      const topicMood = moodOf(list);
      return { name, count: list.length, mood: topicMood, effect: effect[topicMood], headlines: list.slice(0, 3) };
    }).sort((a, b) => b.count - a.count),
    coins: bases
      .map((base) => {
        const own = recent.filter((n) => mentions(base, `${n.title} ${n.summary}`));
        return { base, count: own.length, up: count(own, "up"), down: count(own, "down"), mood: moodOf(own) };
      })
      .sort((a, b) => b.count - a.count),
  };
}
