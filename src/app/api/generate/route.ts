import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { resolveSession } from "@/lib/session";
import { getBillingStatus } from "@/lib/billing";
import { db } from "@/lib/db";
import { chatMessages } from "@/lib/chat-schema";
import { generateImage, generateVideo } from "@/lib/media";
import { quotaCookieValue, readQuota } from "@/lib/free-quota";
import { personaConfigured, ageVerified } from "@/lib/persona";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) {
    return Response.json({ error: "Sign in to generate images." }, { status: 401 });
  }

  if (personaConfigured() && !(await ageVerified(session.user.email || undefined))) {
    return Response.json({ error: "Age verification required (18+).", code: "AGE_VERIFY_REQUIRED", verifyUrl: "/verify" }, { status: 403 });
  }
  const access = await getBillingStatus(session);
  const quota = readQuota(request.headers.get("cookie"), session.ownerKey, request.headers.get("x-timezone"));
  const subscribed = access.reason === "subscribed" || access.reason === "admin"; // admin = unlimited
  if (!subscribed && quota.imagesRemaining <= 0) {
    return Response.json({ error: "You used your 5 free images today. Upgrade to Pro for unlimited, or come back after midnight.", code: "FREE_IMAGE_LIMIT", quota }, { status: 402 });
  }

  let body: { prompt?: unknown; size?: unknown; messageId?: unknown; model?: unknown; kind?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return Response.json({ error: "Describe the image you want." }, { status: 400 });
  }
  if (prompt.length > 1000) {
    return Response.json(
      { error: "Prompts are limited to 1000 characters." },
      { status: 400 },
    );
  }

  const size =
    body.size === 768 || body.size === 1024 || body.size === 512
      ? body.size
      : 1024;

  const requestedModel =
    typeof body.model === "string" ? body.model.trim() : undefined;

  try {
    if (body.kind === "video") {
      const video = await generateVideo(prompt);
      const res = Response.json({ ...video, kind: "video" });
      if (!subscribed) res.headers.append("Set-Cookie", quotaCookieValue({ ...quota, imagesUsed: quota.imagesUsed + 1, imagesRemaining: Math.max(0, quota.imagesRemaining - 1) }, session.ownerKey));
      return res;
    }
    const image = await generateImage(prompt, size, requestedModel);

    if (session.kind === "better-auth" && typeof body.messageId === "string") {
      const [row] = await db
        .select({ content: chatMessages.content })
        .from(chatMessages)
        .where(eq(chatMessages.id, body.messageId))
        .limit(1);
      if (row) {
        const appended = `${row.content}\n\n![${prompt.slice(0, 80)}](${image.dataUrl})`;
        await db
          .update(chatMessages)
          .set({ content: appended.slice(0, 120_000) })
          .where(eq(chatMessages.id, body.messageId));
      }
    }

    const res = Response.json(image);
    if (!subscribed) res.headers.append("Set-Cookie", quotaCookieValue({ ...quota, imagesUsed: quota.imagesUsed + 1, imagesRemaining: Math.max(0, quota.imagesRemaining - 1) }, session.ownerKey));
    return res;
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 502 });
  }
}
