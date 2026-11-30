import type { Metadata } from "next";
import { JetBrains_Mono, Noto_Sans_SC, Noto_Serif_SC } from "next/font/google";
import { TopBar } from "@/components/top-bar";
import { getEnv } from "@/server/env";
import "./globals.css";

const sans = Noto_Sans_SC({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-app-sans",
  display: "swap",
});

const serif = Noto_Serif_SC({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-app-serif",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-app-mono",
  display: "swap",
});

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const env = getEnv();
  return {
    title: { default: env.SITE_TITLE, template: `%s · ${env.SITE_TITLE}` },
    description: env.SITE_DESCRIPTION,
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const siteTitle = process.env.SITE_TITLE?.trim() || "知园";
  return (
    <html lang="zh-Hans">
      <body className={`${sans.variable} ${serif.variable} ${mono.variable} antialiased`}>
        <TopBar siteTitle={siteTitle} />
        {children}
        <footer className="mx-auto max-w-6xl px-4 py-10 text-xs text-muted-foreground lg:px-6">
          {siteTitle} · 未发布的笔记不会出现在首页和目录里
        </footer>
      </body>
    </html>
  );
}
