import {
  MAX_BODY_BYTES,
  corsHeaders,
  docsInfo,
  handleMcp,
  parseErrorResponse,
  type McpContext,
} from "../../../../lib/public-mcp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function contextFrom(request: Request): McpContext {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ip =
    forwardedFor?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown";
  return {
    host: request.headers.get("host"),
    envSiteName: process.env.NEXT_PUBLIC_SITE_NAME ?? null,
    ip,
  };
}

function jsonResponse(
  payload: Record<string, unknown> | null,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  const headers: Record<string, string> = {
    ...corsHeaders(),
    "Cache-Control": "no-store",
    ...(extraHeaders ?? {}),
  };
  if (payload === null) {
    return new Response(null, { status, headers });
  }
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}

/** GET returns connector docs/info JSON (endpoint, tools, links). */
export function GET(request: Request): Response {
  return jsonResponse(docsInfo(contextFrom(request)), 200);
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request): Promise<Response> {
  const ctx = contextFrom(request);

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return jsonResponse(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: `Request body exceeds ${MAX_BODY_BYTES} bytes.` },
      },
      413,
    );
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    return jsonResponse(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: `Request body exceeds ${MAX_BODY_BYTES} bytes.` },
      },
      413,
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    const parseError = parseErrorResponse();
    return jsonResponse(parseError.payload, parseError.status);
  }

  const result = await handleMcp(body, ctx);
  return jsonResponse(result.payload, result.status, result.headers);
}
