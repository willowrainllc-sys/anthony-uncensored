import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** ads.txt: env override, else verified publisher line. */
export function GET() {
  const lines = (process.env.ADS_TXT ?? "")
    .split(/\\n|\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const body =
    lines.length > 0
      ? lines.join("\n") + "\n"
      : "google.com, pub-8342526622040297, DIRECT, f08c47fec0942fa0\n";
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
