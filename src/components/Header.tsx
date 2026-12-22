"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { connections } from "@/lib/binance/ws";
import { useStore } from "@/lib/store";
import { Search } from "./Search";

function Connection() {
  const states = Object.entries(useStore(connections));
  const bad = states.filter(([, s]) => s !== "open");
  const retrying = bad.some(([, s]) => s === "retrying");
  const text = !states.length || (bad.length && !retrying) ? "Bağlanıyor" : retrying ? "Yeniden bağlanıyor" : "Canlı";
  const color = text === "Canlı" ? "bg-up" : "bg-warn";
  return (
    <span
      role="status"
      className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted"
      title={bad.map(([n]) => n).join(", ") || undefined}
    >
      <span className={`size-2 rounded-full ${color}`} />
      {text}
    </span>
  );
}

const LINKS = [
  ["/", "Takip listesi"],
  ["/likidasyonlar", "Likidasyonlar"],
] as const;

export function Header() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
        <nav className="flex items-center gap-1">
          {LINKS.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              aria-current={path === href ? "page" : undefined}
              className={`flex min-h-9 items-center rounded px-2 text-sm ${path === href ? "font-semibold text-ink" : "text-muted hover:text-ink"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="order-last w-full sm:order-none sm:ml-auto sm:w-80">
          <Search />
        </div>
        <div className="ml-auto sm:ml-0">
          <Connection />
        </div>
      </div>
    </header>
  );
}
