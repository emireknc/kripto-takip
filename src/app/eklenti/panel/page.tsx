import type { Metadata } from "next";
import { ExtensionPanel } from "@/components/ExtensionPanel";

export const metadata: Metadata = { title: "Eklenti paneli" };

export default function Page() {
  return <ExtensionPanel />;
}
