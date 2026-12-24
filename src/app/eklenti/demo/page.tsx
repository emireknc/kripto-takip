import type { Metadata } from "next";
import { ExtensionDemo } from "@/components/ExtensionDemo";

export const metadata: Metadata = { title: "Eklenti nasıl çalışıyor?" };

export default function Page() {
  return <ExtensionDemo />;
}
