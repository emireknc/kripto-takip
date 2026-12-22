"use client";

import { EVENTS } from "@/lib/events";
import { eventTime } from "@/lib/format";
import { Message, Panel, useNow } from "./ui";

function remaining(ms: number): string {
  if (ms <= 0) return "açıklandı";
  const h = Math.floor(ms / 3_600_000);
  if (h >= 24) return `${Math.floor(h / 24)} gün sonra`;
  return h ? `${h} saat sonra` : `${Math.max(1, Math.floor(ms / 60_000))} dk sonra`;
}

export function Calendar() {
  const now = useNow();
  // Keep an event visible for two hours after its release.
  const next = now ? EVENTS.filter((e) => e.time > now - 7_200_000).slice(0, 6) : [];
  return (
    <Panel title="Önemli takvim" note="Türkiye saati">
      {!now ? (
        <Message>Yükleniyor…</Message>
      ) : next.length ? (
        <ul>
          {next.map((e) => (
            <li
              key={e.name + e.time}
              className="flex items-baseline justify-between gap-3 border-b border-line px-3 py-2 text-sm last:border-0"
            >
              <div>
                <a href={e.source} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  {e.name}
                </a>
                {e.note && <p className="text-xs text-muted">{e.note}</p>}
              </div>
              <div className="num shrink-0 text-right">
                <p>{eventTime(e.time)}</p>
                <p className={`text-xs ${e.time - now < 86_400_000 ? "text-warn" : "text-muted"}`}>{remaining(e.time - now)}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Message>Takvimde doğrulanmış yeni olay yok.</Message>
      )}
    </Panel>
  );
}
