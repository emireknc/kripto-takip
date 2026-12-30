export type Sentiment = "up" | "down" | "neutral";

export interface NewsItem {
  title: string;
  summary: string;
  source: string;
  url: string;
  /** ms since epoch */
  time: number;
  sentiment: Sentiment;
  /** What the AI model added; missing when the fixed word list labelled the news. */
  ai?: {
    /** Turkish headline. */
    title: string;
    /** Why, in one Turkish sentence. */
    reason: string;
    /** The same in English; missing in older labels. */
    reasonEn?: string;
    /** 1 small, 2 one coin, 3 the whole market. */
    impact: 1 | 2 | 3;
    /** The future day the news is about, ms since epoch. */
    when?: number;
  };
}

/** `body`: the start of the article where the feed carries it. Only the server uses it. */
export type RawNews = Omit<NewsItem, "sentiment" | "ai"> & { body: string };

export interface NewsResponse {
  items: NewsItem[];
  /** Feeds that could not be read this time. */
  failed: string[];
}
