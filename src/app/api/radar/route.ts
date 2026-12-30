import { after } from "next/server";
import { loadNews } from "@/lib/news/feeds";
import { labelNews, labelPending } from "@/lib/news/labels";
import { loadRadar } from "@/lib/radar";

export const maxDuration = 150;

/** What the extension marks under the CoinGlass chart: dates and news for the coins in `coins`. Public data only. */
export async function GET(request: Request) {
  const asked = (new URL(request.url).searchParams.get("coins") ?? "").split(",");
  const bases = [...new Set(asked.filter((b) => /^[A-Z0-9]{1,20}$/.test(b)))].slice(0, 50);
  const { items, pending } = await labelNews((await loadNews()).items);
  after(() => labelPending(pending));
  return Response.json(await loadRadar(items, bases), {
    headers: { "access-control-allow-origin": "*", "cache-control": "public, s-maxage=300, stale-while-revalidate=300" },
  });
}
