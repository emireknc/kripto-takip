import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Engine } from "@/components/Engine";
import { Header } from "@/components/Header";
import "./globals.css";

const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: { default: "Kripto Takip", template: "%s | Kripto Takip" },
  description: "Binance USDT pariteleri için canlı grafik, yön analizi ve likidasyon takibi",
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#0c1017", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${sans.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <Header />
        <main className="mx-auto w-full max-w-[1600px] flex-1 p-3">{children}</main>
        <footer className="mx-auto w-full max-w-[1600px] px-3 py-6 text-sm text-muted">
          Bu site göstergeleri özetler, yatırım tavsiyesi değildir. Kaldıraçlı işlemlerde paranın tamamı kaybedilebilir.
        </footer>
        <Engine />
      </body>
    </html>
  );
}
