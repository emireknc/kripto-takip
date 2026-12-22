import { loadNews, NEWS_CACHE_SECONDS } from "@/lib/news/feeds";

export async function GET() {
  const news = await loadNews();
  if (!news.items.length) return Response.json(news, { status: 502, headers: { "cache-control": "no-store" } });
  return Response.json(news, {
    headers: { "cache-control": `public, s-maxage=${NEWS_CACHE_SECONDS}, stale-while-revalidate=60` },
  });
}
