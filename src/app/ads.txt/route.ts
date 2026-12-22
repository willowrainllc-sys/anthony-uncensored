import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * ads.txt is served from an env var so the publisher line can be added without
 * a redeploy of code. When unset, the standard "no authorized sellers" comment
 * is served, which is a valid ads.txt file (Google treats it as authorised
 * sellers being empty, not as an error).
 */
export function GET() {
  const lines = (process.env.ADS_TXT ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const body =
    lines.length > 0
      ? `${lines.join("\n")}\n`
      : [
          "# ads.txt — no authorized sellers are currently configured.",
          "# Set the ADS_TXT env var with your ad network line(s), for example:",
          "# google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0",
        ].join("\n") + "\n";

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
