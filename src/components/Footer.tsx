"use client";

import { language, say } from "@/lib/lang";
import { useStore } from "@/lib/store";

export function Footer() {
  useStore(language);
  return (
    <footer className="mx-auto w-full max-w-[1600px] px-3 py-6 text-sm text-muted">
      {say(
        "Bu site göstergeleri özetler, yatırım tavsiyesi değildir. Kaldıraçlı işlemlerde paranın tamamı kaybedilebilir.",
        "This site sums up indicators and is not investment advice. Leveraged trades can lose all of your money.",
      )}
    </footer>
  );
}
