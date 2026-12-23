import { ImageResponse } from "next/og";
import { SITE } from "@/lib/branding";

// Distinct launcher/app icons per brand from one codebase:
// Anthony Uncensored = silver "A" + blue slash on navy.
// FreeChat Uncensored = lime neural orb (rings + nodes, no face) on black-green.
// Served as real PNGs at /app-icon/32|64|180|192|512|maskable for
// favicon, apple-touch-icon and PWA manifest (home-screen launcher).
export const runtime = "edge";

const SIZES: Record<string, number> = {
  "32": 32, "64": 64, "180": 180, "192": 192, "512": 512, maskable: 512,
};

export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const { size: key } = await ctx.params;
  const size = SIZES[key] ?? 512;
  const pad = key === "maskable" ? size * 0.14 : 0;
  const u = (size - pad * 2) / 512; // unit scale vs 512 design canvas
  const headers = { "Cache-Control": "public, max-age=86400, immutable" };

  if (SITE.isFreechat) {
    const nodes: Array<[number, number]> = [
      [0, -165], [143, -83], [143, 83], [0, 165], [-143, 83], [-143, -83], [84, -84], [-84, 84],
    ];
    return new ImageResponse(
      (
        <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(180deg,#0d180a,#030603)", borderRadius: key === "maskable" ? 0 : size * 0.22 }}>
          <div style={{ position: "relative", width: 512 * u, height: 512 * u, display: "flex" }}>
            {[330, 238, 148].map((d, i) => (
              <div key={d} style={{ position: "absolute", left: (512 - d) / 2 * u, top: (512 - d) / 2 * u, width: d * u, height: d * u, borderRadius: 9999, border: `${(i === 0 ? 14 : 10) * u}px solid ${i === 0 ? "#bfff00" : i === 1 ? "#8cdc28" : "#d9ff7a"}` }} />
            ))}
            {nodes.map(([x, y], i) => (
              <div key={i} style={{ position: "absolute", left: (256 + x - 18) * u, top: (256 + y - 18) * u, width: 36 * u, height: 36 * u, borderRadius: 9999, background: "#d9ff7a", border: `${4 * u}px solid #142805` }} />
            ))}
            <div style={{ position: "absolute", left: (256 - 24) * u, top: (256 - 24) * u, width: 48 * u, height: 48 * u, borderRadius: 9999, background: "#d9ff7a", border: `${4 * u}px solid #142805` }} />
          </div>
        </div>
      ),
      { width: size, height: size, headers },
    );
  }

  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(180deg,#0a1630,#030714)", borderRadius: key === "maskable" ? 0 : size * 0.22 }}>
        <div style={{ position: "relative", width: 512 * u, height: 512 * u, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontSize: 330 * u, fontWeight: 800, color: "#e2ecf8", lineHeight: 1 }}>A</div>
          <div style={{ position: "absolute", left: 96 * u, top: 250 * u, width: 330 * u, height: 26 * u, background: "linear-gradient(90deg,#38a8ff,#93d5ff)", borderRadius: 9999, transform: "rotate(-49deg)" }} />
        </div>
      </div>
    ),
    { width: size, height: size, headers },
  );
}
