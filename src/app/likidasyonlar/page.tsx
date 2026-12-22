import type { Metadata } from "next";
import { LiquidationPanel } from "@/components/Liquidations";

export const metadata: Metadata = { title: "Likidasyonlar" };

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl">
      <LiquidationPanel rows={200} />
    </div>
  );
}
