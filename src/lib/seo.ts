import { SITE, DEFAULT_SITE_URL } from "./branding";

/**
 * Shared metadata defaults. Layout owns the real metadata; this is exported for
 * any page that wants a consistent subset.
 */
export const seoMetadata = {
  title: `${SITE.name} — ${SITE.tagline}`,
  description: SITE.description,
  metadataBase: new URL(DEFAULT_SITE_URL),
  alternates: { canonical: `${DEFAULT_SITE_URL}/` },
  openGraph: {
    title: SITE.name,
    url: `${DEFAULT_SITE_URL}/`,
    siteName: SITE.name,
    description: SITE.description,
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image" as const,
    title: SITE.name,
    description: SITE.description,
    images: ["/opengraph-image.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180" }],
  },
  manifest: "/manifest.webmanifest",
};
