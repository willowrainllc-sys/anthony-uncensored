"use client";
import Link from "next/link";
/** Floating connector dock: hyper-real glass orbs, tasteful, layout-safe.
 * Right-edge vertical dock, specular highlight + layered shadow, hover label,
 * reduced-motion respected via CSS. Same buttons both brands, brand-tinted. */
export function FloatingConnectors() {
  return (
    <nav aria-label="Quick connectors" className="fc-dock">
      <Link href="/connectors" className="fc-orb" aria-label="Connectors — 100+ tools">
        <span className="fc-orb-core" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="6" cy="6" r="2.4"/><circle cx="18" cy="8" r="2.4"/><circle cx="10" cy="18" r="2.4"/><path d="M8.2 7.2 15.8 7.8M7.4 8.2l1.6 7.4M16.4 10.2l-4.2 5.8"/></svg>
        </span>
        <span className="fc-orb-label">Connectors</span>
      </Link>
      <Link href="/agent?tab=browser" className="fc-orb" aria-label="Agent browser">
        <span className="fc-orb-core" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3Z"/></svg>
        </span>
        <span className="fc-orb-label">Browser</span>
      </Link>
      <Link href="/feed" className="fc-orb" aria-label="Feed">
        <span className="fc-orb-core" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14"/><circle cx="6" cy="18" r="1.6" fill="currentColor" stroke="none"/></svg>
        </span>
        <span className="fc-orb-label">Feed</span>
      </Link>
    </nav>
  );
}
