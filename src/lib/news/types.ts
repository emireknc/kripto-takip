export type Sentiment = "up" | "down" | "neutral";

export interface NewsItem {
  title: string;
  summary: string;
  source: string;
  url: string;
  /** ms since epoch */
  time: number;
  sentiment: Sentiment;
}

export interface NewsResponse {
  items: NewsItem[];
  /** Feeds that could not be read this time. */
  failed: string[];
}
