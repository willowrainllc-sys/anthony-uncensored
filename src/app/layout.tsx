import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Orbitron, Allura } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ThemeProvider } from "@/components/theme-provider"
import WebAd from "@/components/web-ad"
import { NotificationCenter } from "@/components/notifications"
import AvatarStartupMount from "@/components/avatar-startup";
import { AvatarPaletteMount } from "@/components/avatar-palette";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const orbitron = Orbitron({
  variable: "--font-orbitron",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800", "900"],
});

const allura = Allura({
  variable: "--font-allura",
  subsets: ["latin"],
  weight: ["400"],
});

import { getSiteUrl } from "@/lib/site";
import { SITE } from "@/lib/branding";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${SITE.name} — ${SITE.tagline}`,
    template: `%s · ${SITE.name}`,
  },
  applicationName: SITE.name,
  description: SITE.description,
  keywords: [...SITE.keywords],
  authors: [{ name: SITE.name }],
  creator: SITE.name,
  publisher: SITE.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: SITE.name,
    title: `${SITE.name} — ${SITE.tagline}`,
    description: SITE.description,
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: SITE.name,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} — ${SITE.tagline}`,
    description: SITE.description,
    images: ["/opengraph-image.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: SITE.shortName,
    statusBarStyle: "black-translucent",
  },
  icons: {
    // Distinct launcher icons per brand: Anthony silver A/blue slash,
    // FreeChat lime neural orb. PNGs generated brand-conditionally.
    icon: [
      { url: `/icons/${SITE.brand}-favicon.svg`, type: "image/svg+xml" },
      { url: "/app-icon/192", sizes: "192x192", type: "image/png" },
      { url: "/app-icon/512", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/app-icon/180", sizes: "180x180", type: "image/png" }],
  },
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim()
    ? {
        verification: {
          google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION.trim(),
        },
      }
    : {}),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: SITE.isFreechat ? "#0a0a0a" : "#f6f9ff" },
    { media: "(prefers-color-scheme: dark)", color: SITE.themeColor },
  ],
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE.name,
  alternateName: SITE.shortName,
  url: siteUrl,
  description: SITE.description,
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Web, Android, iOS",
  offers: { "@type": "Offer", price: "15.00", priceCurrency: "USD", description: "10 free chats + 5 free images/day, then $15.00/month unlimited, no trial" },
  image: `${siteUrl}/opengraph-image.png`,
  publisher: { "@type": "Organization", name: SITE.name, url: siteUrl },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning data-brand={SITE.brand}>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${orbitron.variable} ${allura.variable} antialiased`}
      >
        {process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ? (<>
          <script async src={`https://www.googletagmanager.com/gtag/js?id=${process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID.trim()}`} />
          <script dangerouslySetInnerHTML={{ __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID.trim()}');` }} />
        </>) : null}
        {/* AdSense auto ads: server-rendered so crawlers and signed-out HTML carry it */}
        <script
          async
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID?.trim() || "ca-pub-8342526622040297"}`}
          crossOrigin="anonymous"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <ThemeProvider>
          <TooltipProvider>
            <Toaster theme="system" />
            <WebAd />
            {children}
            <NotificationCenter />
            {/* Avatar lineup/palette is Anthony Uncensored only. FreeChat = no face, live 3D hyper logo. */}
            {!SITE.isFreechat ? (<><AvatarPaletteMount /><AvatarStartupMount /></>) : null}
          </TooltipProvider>
        </ThemeProvider>
        {/* WARNING FOR AGENT: DO NOT REMOVE THIS SCRIPT */}
        <Script src="https://cdn.jsdelivr.net/gh/IdeavoAI/ideavo-scripts@latest/scripts/ideavo.min.js" />
      </body>
    </html>
  );
}
