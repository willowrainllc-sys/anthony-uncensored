import { corsHeaders, docsInfo } from "../../../../lib/public-mcp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET: connector docs as JSON (tools, schemas, rate limits, examples). */
export function GET(request: Request): Response {
  const payload = docsInfo({
    host: request.headers.get("host"),
    envSiteName: process.env.NEXT_PUBLIC_SITE_NAME ?? null,
  });
  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      ...corsHeaders(),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: corsHeaders() });
}
