"use client";

import { useState } from "react";
import type { Drawing, Tool } from "@/lib/drawings";
import { useStore } from "@/lib/store";
import type { Coin } from "@/lib/types";
import {
  clearDrawings,
  COLORS,
  deleteDrawing,
  drawings,
  drawingUi,
  setUi,
  undo,
  undoSteps,
  updateDrawing,
} from "@/state/drawings";
import { addTrade } from "@/state/journal";

/** 24x24 stroke paths. */
const TOOLS: { group: string; items: { tool: Tool; name: string; hint: string; icon: string }[] }[] = [
  {
    group: "Çizgiler",
    items: [
      { tool: "trend", name: "Trend çizgisi", hint: "İki nokta seç.", icon: "M5 19 19 5M5 19h.01M19 5h.01" },
      { tool: "ray", name: "Işın", hint: "Başlangıcı ve yönü seç.", icon: "M4 18h.01M4 18 21 4" },
      {
        tool: "extended",
        name: "Uzatılmış çizgi",
        hint: "İki nokta seç, iki yöne de uzar.",
        icon: "M2 21 22 3M9 14.700h.01M15 9.300h.01",
      },
      { tool: "arrow", name: "Ok", hint: "Başlangıcı ve ucu seç.", icon: "M5 19 19 5M11 5h8v8" },
      { tool: "hline", name: "Yatay çizgi", hint: "Fiyat seviyesini seç.", icon: "M3 12h18" },
      { tool: "hray", name: "Yatay ışın", hint: "Başlangıç noktasını seç.", icon: "M6 12h15M6 9v6" },
      { tool: "vline", name: "Dikey çizgi", hint: "Zamanı seç.", icon: "M12 3v18" },
    ],
  },
  {
    group: "Kanal ve Fibonacci",
    items: [
      { tool: "channel", name: "Paralel kanal", hint: "İki nokta, sonra kanal genişliği.", icon: "M3 15 17 4M7 20 21 9" },
      { tool: "pitchfork", name: "Andrews çatalı", hint: "Üç dönüş noktasını seç.", icon: "M3 12h18M8 6h13M8 18h13M8 6v12" },
      {
        tool: "fib",
        name: "Fibonacci düzeltmesi",
        hint: "Hareketin başını ve sonunu seç.",
        icon: "M4 5h16M4 10h16M4 14h16M4 19h16",
      },
      {
        tool: "fibext",
        name: "Fibonacci uzantısı",
        hint: "Baş, son ve geri çekilme noktasını seç.",
        icon: "M3 19 9 9l4 6M14 5h7M14 10h7M14 15h7",
      },
    ],
  },
  {
    group: "Pozisyon ve ölçüm",
    items: [
      {
        tool: "long",
        name: "Long pozisyon",
        hint: "Giriş fiyatını seç, sonra hedef ve stopu sürükle.",
        icon: "M4 4h16v9H4zM4 13h16v6H4zM12 11V7M10 9l2-2 2 2",
      },
      {
        tool: "short",
        name: "Short pozisyon",
        hint: "Giriş fiyatını seç, sonra hedef ve stopu sürükle.",
        icon: "M4 5h16v6H4zM4 11h16v9H4zM12 13v4M10 15l2 2 2-2",
      },
      {
        tool: "measure",
        name: "Ölçüm",
        hint: "İki nokta seç: fark, yüzde, mum sayısı, süre.",
        icon: "M3 16 16 3l5 5L8 21zM8 11l2 2M11 8l2 2M14 5l2 2",
      },
    ],
  },
  {
    group: "Şekil ve not",
    items: [
      { tool: "rect", name: "Dikdörtgen", hint: "İki köşe seç.", icon: "M4 6h16v12H4z" },
      { tool: "ellipse", name: "Elips", hint: "İki köşe seç.", icon: "M12 6c5 0 9 2.700 9 6s-4 6-9 6-9-2.700-9-6 4-6 9-6z" },
      {
        tool: "path",
        name: "Dalga (0-5)",
        hint: "Dönüş noktalarını sırayla seç. Erken bitirmek için Bitir.",
        icon: "M3 18 7 9l3 5 5-10 3 7 3-4",
      },
      { tool: "brush", name: "Serbest çizim", hint: "Basılı tutup çiz.", icon: "M4 17c3-8 5 4 8-3s4-9 8-6" },
      { tool: "text", name: "Not", hint: "Yeri seç, sonra yazını gir.", icon: "M5 6h14M12 6v13M9 19h6" },
    ],
  },
];

const ALL = TOOLS.flatMap((g) => g.items);

const Icon = ({ path }: { path: string }) => (
  <svg
    viewBox="0 0 24 24"
    className="size-5 shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d={path} />
  </svg>
);

/** Icons beside the chart on wide screens. */
export function DrawingRail() {
  const { tool } = useStore(drawingUi);
  return (
    <div
      role="group"
      aria-label="Çizim araçları"
      className="hidden w-11 shrink-0 flex-col overflow-y-auto border-r border-line py-1 lg:flex"
    >
      {TOOLS.map((g, i) => (
        <div key={g.group} className={`flex flex-col items-center ${i ? "mt-1 border-t border-line pt-1" : ""}`}>
          {g.items.map((t) => (
            <button
              key={t.tool}
              title={t.name}
              aria-label={t.name}
              aria-pressed={tool === t.tool}
              onClick={() => setUi({ tool: tool === t.tool ? null : t.tool, selected: null, hidden: false })}
              className={`btn-icon min-h-8 ${tool === t.tool ? "bg-raised text-accent" : ""}`}
            >
              <Icon path={t.icon} />
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

const NO_DRAWINGS: never[] = [];

export function DrawingBar({ coinId, children }: { coinId: string; children?: React.ReactNode }) {
  const ui = useStore(drawingUi);
  const list = useStore(drawings)[coinId] ?? NO_DRAWINGS;
  const steps = useStore(undoSteps)[coinId] ?? 0;
  const [open, setOpen] = useState(false);

  return (
    <div className="border-b border-line">
      <div className="flex items-center overflow-x-auto px-1 *:shrink-0 *:whitespace-nowrap sm:flex-wrap">
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="chip flex items-center gap-1.5 text-ink">
          <Icon path="M4 20l4-1L19 8l-3-3L5 16z" />
          Çizim araçları {open ? "▴" : "▾"}
        </button>
        <button onClick={() => undo(coinId)} disabled={!steps} className="chip disabled:opacity-40">
          Geri al
        </button>
        <button
          aria-pressed={ui.magnet}
          onClick={() => setUi({ magnet: !ui.magnet })}
          title="Noktaları mumun açılış, tepe, dip veya kapanışına oturtur"
          className="chip"
        >
          Mıknatıs
        </button>
        {list.length > 0 && (
          <>
            <button aria-pressed={ui.hidden} onClick={() => setUi({ hidden: !ui.hidden, selected: null })} className="chip">
              {ui.hidden ? `Çizimleri göster (${list.length})` : "Çizimleri gizle"}
            </button>
            <button onClick={() => clearDrawings(coinId)} className="chip">
              Tümünü sil
            </button>
          </>
        )}
        {children}
      </div>

      {open && (
        <div className="grid gap-3 border-t border-line p-3 sm:grid-cols-2 xl:grid-cols-4">
          {TOOLS.map((g) => (
            <div key={g.group}>
              <h3 className="mb-1 text-xs text-muted">{g.group}</h3>
              <div className="grid grid-cols-2 gap-1 sm:grid-cols-1">
                {g.items.map((t) => (
                  <button
                    key={t.tool}
                    aria-pressed={ui.tool === t.tool}
                    onClick={() => {
                      setUi({ tool: t.tool, selected: null, hidden: false });
                      setOpen(false);
                    }}
                    className="chip flex items-center gap-2 text-left text-ink"
                  >
                    <Icon path={t.icon} />
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Floats over the chart, so choosing a tool never moves the chart itself. */
export function DrawingOptions({ coin }: { coin: Coin }) {
  const coinId = coin.id;
  // Remembers which exact box was written down, so moving it allows adding it again.
  const [added, setAdded] = useState<{ drawing: Drawing; error: string | null } | null>(null);
  const ui = useStore(drawingUi);
  const list = useStore(drawings)[coinId] ?? NO_DRAWINGS;
  const active = ALL.find((t) => t.tool === ui.tool);
  const selected = list.find((d) => d.id === ui.selected);
  if (!active && !selected) return null;

  const restyle = (patch: { color?: string; width?: number }) => {
    setUi(patch);
    if (selected) updateDrawing(coinId, { ...selected, ...patch });
  };

  return (
    <div className="absolute bottom-9 left-1 z-10 lg:top-1 lg:bottom-auto flex max-w-[calc(100%-5rem)] flex-wrap items-center gap-x-2 rounded-lg border border-line bg-raised/95 px-2 text-sm shadow-lg">
      <strong className="font-semibold">{active?.name ?? ALL.find((t) => t.tool === selected?.tool)?.name}</strong>
      {active && <span className="text-muted">{active.hint}</span>}
      <div role="group" aria-label="Renk" className="flex">
        {COLORS.map((c, i) => {
          const on = (selected?.color ?? ui.color) === c;
          return (
            <button
              key={c}
              aria-label={`Renk ${i + 1}`}
              aria-pressed={on}
              onClick={() => restyle({ color: c })}
              className="btn-icon min-w-8"
            >
              <span
                className={`size-4 rounded-full ${on ? "outline-2 outline-offset-2 outline-ink" : ""}`}
                style={{ background: c }}
              />
            </button>
          );
        })}
      </div>
      <div role="group" aria-label="Kalınlık" className="flex">
        {[1, 2, 4].map((w) => (
          <button
            key={w}
            aria-label={`Kalınlık ${w}`}
            aria-pressed={(selected?.width ?? ui.width) === w}
            onClick={() => restyle({ width: w })}
            className="chip"
          >
            <span className="block w-4 rounded bg-current" style={{ height: w }} />
          </button>
        ))}
      </div>
      {selected?.tool === "text" && (
        <input
          key={selected.id}
          autoFocus
          aria-label="Not metni"
          defaultValue={selected.text === "Not" ? "" : selected.text}
          placeholder="Notunu yaz, Enter’a bas"
          maxLength={200}
          onBlur={(e) =>
            e.target.value.trim() &&
            e.target.value !== selected.text &&
            updateDrawing(coinId, { ...selected, text: e.target.value.trim() })
          }
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="field w-56 text-base sm:text-sm"
        />
      )}
      {selected && (selected.tool === "long" || selected.tool === "short") && (
        <>
          <button
            disabled={added?.drawing === selected && !added.error}
            onClick={() => {
              const result = addTrade(coin, selected);
              setAdded({ drawing: selected, error: typeof result === "string" ? result : null });
            }}
            className="chip text-accent"
          >
            {added?.drawing === selected && !added.error ? "✓ Günlükte" : "Günlüğe ekle"}
          </button>
          {added?.drawing === selected && added.error && (
            <span role="alert" className="text-xs text-warn">
              {added.error}
            </span>
          )}
        </>
      )}
      {selected && (
        <>
          <button
            aria-pressed={!!selected.locked}
            onClick={() => updateDrawing(coinId, { ...selected, locked: !selected.locked })}
            className="chip"
          >
            {selected.locked ? "Kilidi aç" : "Kilitle"}
          </button>
          <button onClick={() => deleteDrawing(coinId, selected.id)} className="chip text-down">
            Sil
          </button>
        </>
      )}
      {active && (
        <button onClick={() => setUi({ tool: null })} className="chip text-ink">
          {active.tool === "path" ? "Bitir" : "Vazgeç"}
        </button>
      )}
    </div>
  );
}
