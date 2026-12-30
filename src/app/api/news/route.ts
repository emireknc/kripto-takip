import { after } from "next/server";
import { loadNews, NEWS_CACHE_SECONDS } from "@/lib/news/feeds";
import { labelNews, labelPending } from "@/lib/news/labels";
import type { NewsResponse } from "@/lib/news/types";

export const maxDuration = 150;

export async function GET() {
  const { items: raw, failed } = await loadNews();
  const { items, pending } = await labelNews(raw);
  const news: NewsResponse = { items, failed };
  if (!items.length) return Response.json(news, { status: 502, headers: { "cache-control": "no-store" } });
  // The visitor does not wait for the model: its labels are there the next time.
  after(() => labelPending(pending));
  return Response.json(news, {
    headers: { "cache-control": `public, s-maxage=${NEWS_CACHE_SECONDS}, stale-while-revalidate=60` },
  });
}
