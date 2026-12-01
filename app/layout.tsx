import type { Metadata } from "next";
import { Noto_Sans_TC, Noto_Serif_TC } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const sans = Noto_Sans_TC({
  weight: ["400", "500", "700"],
  subsets: ["latin"],
  variable: "--font-app-sans",
  display: "swap",
});

const serif = Noto_Serif_TC({
  weight: ["600", "700"],
  subsets: ["latin"],
  variable: "--font-app-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "賽事簿",
    template: "%s · 賽事簿",
  },
  description: "香港賽馬會本地賽果存檔。每場每匹馬的名次，同賽果頁上的開跑時獨贏賠率。",
};

export const dynamic = "force-dynamic";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant" className={`${sans.variable} ${serif.variable}`}>
      <body className="antialiased">
        <div className="ledger-rule h-1" />
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">{children}</main>
        <footer className="mx-auto w-full max-w-6xl px-4 pb-10 text-sm leading-6 text-muted-foreground">
          <p>
            賽事簿只整理已公布的賽果同開跑時獨贏賠率，不是貼士，亦沒有勝出預測。資料來自香港賽馬會公開賽果頁，本工具與馬會沒有關係。退出馬匹多數沒有獨贏賠率，頁面留空就代表沒有公布，不會用估計數字填補。
          </p>
        </footer>
      </body>
    </html>
  );
}
