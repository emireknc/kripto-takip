import { after } from "next/server";
import { loadNews } from "@/lib/news/feeds";
import { datedNews, labelNews, labelPending } from "@/lib/news/labels";
import { KEEP, loadRadar } from "@/lib/radar";

export const maxDuration = 150;

/** What the extension marks under the CoinGlass chart: dates and news for the coins in `coins`. Public data only. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const asked = (query.get("coins") ?? "").split(",");
  const lang = query.get("lang") === "en" ? "en" : "tr";
  const bases = [...new Set(asked.filter((b) => /^[A-Z0-9]{1,20}$/.test(b)))].slice(0, 50);
  const [{ items, pending }, dated] = await Promise.all([
    loadNews().then((news) => labelNews(news.items)),
    datedNews(Date.now() - KEEP.release),
  ]);
  const urls = new Set(items.map((n) => n.url));
  const all = [...items, ...dated.filter((n) => !urls.has(n.url))];
  after(() => labelPending(pending));
  return Response.json(await loadRadar(all, bases, Date.now(), lang), {
    headers: { "access-control-allow-origin": "*", "cache-control": "public, s-maxage=300, stale-while-revalidate=300" },
  });
}
