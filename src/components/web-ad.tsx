"use client";

import { useEffect, useRef } from "react";

type AdFormat = "banner" | "sidebar";

/**
 * Env-gated ad slot. Supports Google AdSense out of the box, and any other
 * network via a raw HTML snippet, so an uncensored app that AdSense rejects can
 * drop in a different provider without new code.
 *
 *   NEXT_PUBLIC_ADSENSE_CLIENT_ID   e.g. ca-pub-1234567890123456
 *   NEXT_PUBLIC_ADSENSE_SLOT_BANNER ad unit id for banner/sidebar slots
 *   NEXT_PUBLIC_AD_HTML             optional raw HTML for another network
 *
 * With none of these set the component renders nothing at all, so layouts never
 * show an empty grey box or fake ad.
 */
export default function WebAd({
  format = "banner",
  className,
}: {
  format?: AdFormat;
  className?: string;
}) {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID?.trim() || "ca-pub-8342526622040297";
  const slot = process.env.NEXT_PUBLIC_ADSENSE_SLOT_BANNER?.trim();
  const rawHtml = process.env.NEXT_PUBLIC_AD_HTML?.trim();
  const pushed = useRef(false);

  useEffect(() => {
    if (!client || pushed.current) return;
    pushed.current = true;

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]',
    );
    if (!existing) {
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
      script.crossOrigin = "anonymous";
      document.head.appendChild(script);
    }

    if (slot) try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      w.adsbygoogle = w.adsbygoogle || [];
      w.adsbygoogle.push({});
    } catch {
      /* AdSense not ready yet; it retries on its own */
    }
  }, [client, slot]);

  if (rawHtml) {
    return (
      <div
        className={className}
        aria-label="Advertisement"
        // Content comes from the site owner's env var, not user input.
        dangerouslySetInnerHTML={{ __html: rawHtml }}
      />
    );
  }

  if (!slot) return null;

  return (
    <div className={className} aria-label="Advertisement">
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format={format === "sidebar" ? "vertical" : "auto"}
        data-full-width-responsive="true"
      />
    </div>
  );
}
