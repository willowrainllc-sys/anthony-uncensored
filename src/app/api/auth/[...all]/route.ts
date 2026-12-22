import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

const { GET: authGet, POST: authPost } = toNextJsHandler(auth);

/**
 * When something throws that is not a Better Auth `APIError` — most often the
 * database pool failing to connect — better-call logs `# SERVER_ERROR` and
 * returns an *empty* 500. The browser then shows a generic "Could not sign up."
 * with no clue what went wrong.
 *
 * We keep the handler untouched and only post-process that empty 500 into a
 * JSON error body shaped like Better Auth's own errors
 * (`{ message, code }`) so the client can surface it. The real cause is logged
 * by better-call / our `onAPIError` hook in the deployment logs.
 */
async function withReadableErrors(
  handler: (request: Request) => Promise<Response>,
  request: Request,
): Promise<Response> {
  const response = await handler(request);
  if (response.status !== 500) return response;

  const body = await response.clone().text();
  if (body.trim()) return response;

  return Response.json(
    {
      message:
        "The account service is temporarily unavailable. This usually means the server cannot reach its database (DATABASE_URL). Please try again shortly.",
      code: "SERVICE_UNAVAILABLE",
    },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(request: Request) {
  return withReadableErrors(authGet, request).catch((error) => {
    console.error("[auth:GET]", error);
    return Response.json(
      { message: "Authentication service error.", code: "AUTH_SERVER_ERROR" },
      { status: 500 },
    );
  });
}

export async function POST(request: Request) {
  return withReadableErrors(authPost, request).catch((error) => {
    console.error("[auth:POST]", error);
    return Response.json(
      { message: "Authentication service error.", code: "AUTH_SERVER_ERROR" },
      { status: 500 },
    );
  });
}
