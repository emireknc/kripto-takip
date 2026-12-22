"use client";

import { useState, useSyncExternalStore } from "react";
import { price } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Coin } from "@/lib/types";
import { addAlert, alerts, removeAlert } from "@/state/alerts";
import { coins } from "@/state/market";
import { setSetting, settings } from "@/state/settings";
import { Panel } from "./ui";

type Permission = NotificationPermission | "unsupported";

const permissionListeners = new Set<() => void>();
const usePermission = () =>
  useSyncExternalStore<Permission>(
    (fn) => {
      permissionListeners.add(fn);
      return () => permissionListeners.delete(fn);
    },
    () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission),
    () => "default",
  );

async function askPermission() {
  if (typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission();
  permissionListeners.forEach((l) => l());
}

function PermissionNote() {
  const p = usePermission();
  return (
    <div className="space-y-2 text-xs text-muted">
      <p>
        Alarmlar yalnızca bu site açıkken çalışır. Telefonda ekran kapanınca veya sekme uyuyunca gecikebilir ya da gelmeyebilir.
      </p>
      {p === "default" && (
        <button onClick={askPermission} className="btn text-sm text-ink">
          Tarayıcı bildirimlerine izin ver
        </button>
      )}
      {p === "denied" && (
        <p className="text-warn">
          Bildirim izni kapalı. Uyarılar yalnızca sayfa içinde görünür; izni tarayıcının site ayarlarından açabilirsin.
        </p>
      )}
      {p === "unsupported" && (
        <p className="text-warn">Bu tarayıcı bildirim desteklemiyor. Uyarılar yalnızca sayfa içinde görünür.</p>
      )}
    </div>
  );
}

/** Alerts for one coin with a form, or all alerts on the home page. */
export function AlertsPanel({ coin, current }: { coin?: Coin; current?: number }) {
  const list = useStore(alerts).filter((a) => !coin || a.id === coin.id);
  const { byId } = useStore(coins);
  const { directionAlerts } = useStore(settings);
  const [target, setTarget] = useState("");

  return (
    <Panel title="Alarmlar">
      <div className="space-y-3 p-3">
        {coin && (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!current || !(+target > 0)) return;
              addAlert(coin.id, +target, current);
              setTarget("");
              void askPermission();
            }}
          >
            <label className="flex-1 text-sm">
              <span className="text-xs text-muted">Hedef fiyat</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                required
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder={current ? `Güncel: ${current.toFixed(coin.decimals)}` : ""}
                className="field num mt-0.5 text-base sm:text-sm"
              />
            </label>
            <button className="btn" disabled={!current}>
              Alarm kur
            </button>
          </form>
        )}
        {list.length > 0 && (
          <ul className="divide-y divide-line text-sm">
            {list.map((a) => {
              const c = byId.get(a.id);
              return (
                <li key={a.key} className="flex items-center justify-between gap-2">
                  <span>
                    {!coin && <strong>{c?.base ?? a.id} </strong>}
                    <span className="num">{price(a.price, c?.decimals ?? 2)}</span>{" "}
                    {a.when === "above" ? "üstüne çıkınca" : "altına inince"}
                  </span>
                  <button onClick={() => removeAlert(a.key)} aria-label="Alarmı sil" title="Alarmı sil" className="btn-icon">
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {!coin && !list.length && <p className="text-sm text-muted">Kurulu fiyat alarmı yok. Coin sayfasından ekleyebilirsin.</p>}
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={directionAlerts}
            onChange={(e) => {
              setSetting("directionAlerts", e.target.checked);
              if (e.target.checked) void askPermission();
            }}
            className="size-4 accent-accent"
          />
          Takip listesinde 15m yön etiketi değişince haber ver
        </label>
        <PermissionNote />
      </div>
    </Panel>
  );
}
