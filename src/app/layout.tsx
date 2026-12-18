import type { Metadata, Viewport } from "next";
import { Manrope, Outfit } from "next/font/google";
import "./globals.css";
import SiteHeader, { SiteFooter } from "@/components/SiteHeader";
import BottomNav from "@/components/BottomNav";
import SiteAnnouncements from "@/components/SiteAnnouncements";
import UploadTray from "@/components/admin/UploadTray";
import { getActiveAnnouncements, getSiteConfig, resolveAccent } from "@/lib/site-config";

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

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSiteConfig();
  const titleDefault = `${site.siteName} — ${site.tagline}`;
  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: titleDefault,
      template: `%s · ${site.siteName}`,
    },
    description: `${site.siteName} is a streaming home for feature films, series, shorts and licensed classics.`,
    applicationName: site.siteName,
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: site.siteName, statusBarStyle: "black-translucent" },
    icons: site.faviconUrl ? { icon: site.faviconUrl } : undefined,
    openGraph: {
      title: titleDefault,
      description: `Watch feature films, series and shorts in HD on ${site.siteName}.`,
      url: siteUrl,
      siteName: site.siteName,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: site.siteName,
      description: `Watch feature films and shorts in HD on ${site.siteName}.`,
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#06070b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [site, announcements] = await Promise.all([getSiteConfig(), getActiveAnnouncements()]);
  const accent = resolveAccent(site.accent);
  const accentCss = `html:root{--color-fox-300:${accent.shades[300]} !important;--color-fox-400:${accent.shades[400]} !important;--color-fox-500:${accent.shades[500]} !important;--color-fox-600:${accent.shades[600]} !important;}`;

  return (
    <html lang="en" data-bg={site.background} className={`${manrope.variable} ${outfit.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: accentCss }} />
      </head>
      <body className="antialiased">
        <div className="flex min-h-screen flex-col">
          <SiteHeader siteName={site.siteName} logoUrl={site.logoUrl} features={site.features} />
          <SiteAnnouncements announcements={announcements} enabled={site.features.showAnnouncements} />
          <main className="flex-1">{children}</main>
          <SiteFooter text={site.footerText} />
          <BottomNav features={site.features} />
          {/* Persistent upload manager: keeps running while the admin browses the public site */}
          <UploadTray />
        </div>
      </body>
    </html>
  );
}
