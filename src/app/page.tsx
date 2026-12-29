import { AlertsPanel } from "@/components/Alerts";
import { Calendar } from "@/components/Calendar";
import { JournalPanel } from "@/components/Journal";
import { LearnedWatchlist } from "@/components/Learn";
import { ScorecardPanel } from "@/components/Scorecard";
import { ShadowPanel } from "@/components/ShadowPanel";
import { DailyDigest, NewsPanel } from "@/components/News";
import { LevelScan } from "@/components/LevelScan";
import { Suggestions } from "@/components/Suggestions";
import { Watchlist } from "@/components/Watchlist";

export default function Home() {
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <h1 className="sr-only">Kripto takip listesi</h1>
      <div className="min-w-0 space-y-3">
        <Watchlist />
        <LearnedWatchlist />
        <LevelScan />
        <Suggestions />
        <NewsPanel />
        <DailyDigest />
      </div>
      <div className="space-y-3">
        <Calendar />
        <JournalPanel />
        <ScorecardPanel />
        <ShadowPanel />
        <AlertsPanel />
      </div>
    </div>
  );
}
