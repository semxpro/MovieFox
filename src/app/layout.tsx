import type { Metadata, Viewport } from "next";
import { Manrope, Outfit } from "next/font/google";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";
import BottomNav from "@/components/BottomNav";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://moviefox.cyou";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "MovieFox — Premium movies, shorts and timeless classics",
    template: "%s · MovieFox",
  },
  description:
    "MovieFox is a premium streaming home for feature films, short films and licensed classics. Watch in HD with a beautiful player built for every screen.",
  applicationName: "MovieFox",
  openGraph: {
    title: "MovieFox — Premium movies, shorts and timeless classics",
    description: "Watch feature films and shorts in HD on MovieFox.",
    url: siteUrl,
    siteName: "MovieFox",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "MovieFox",
    description: "Watch feature films and shorts in HD on MovieFox.",
  },
};

export const viewport: Viewport = {
  themeColor: "#06070b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${outfit.variable}`}>
      <body className="antialiased">
        <div className="flex min-h-screen flex-col">
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <BottomNav />
        </div>
      </body>
    </html>
  );
}
