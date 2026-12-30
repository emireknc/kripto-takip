"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { connections } from "@/lib/binance/ws";
import { useStore } from "@/lib/store";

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

const Logo = () => (
  <svg viewBox="0 0 128 128" aria-hidden="true" className="size-6">
    <rect x="8" y="8" width="112" height="112" rx="26" fill="#151b26" stroke="#6ea8fe" strokeWidth="5" />
    <rect x="62" y="30" width="42" height="32" rx="4" fill="#2ebd85" />
    <rect x="62" y="66" width="42" height="32" rx="4" fill="#f6465d" />
    <path d="M38 28v72" stroke="#dde3ec" strokeWidth="6" strokeLinecap="round" />
    <rect x="27" y="44" width="22" height="38" rx="4" fill="#dde3ec" />
  </svg>
);

const LINKS = [
  ["/", "Takip listesi"],
  ["/likidasyonlar", "Likidasyonlar"],
  ["/eklenti", "CoinGlass eklentisi"],
] as const;

export function Header() {
  const path = usePathname();
  // Shown inside the browser extension, which has its own bar.
  if (path === "/eklenti/panel") return null;
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
        <Link href="/" className="flex min-h-9 items-center gap-2 font-bold max-sm:hidden">
          <Logo />
          Kripto Takip
        </Link>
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
        <div className="ml-auto">
          <Connection />
        </div>
      </div>
    </header>
  );
}
