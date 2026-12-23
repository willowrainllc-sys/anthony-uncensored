import { NextRequest } from "next/server";
import crypto from "crypto";
import { addMail, ownerForAddress } from "@/lib/agent-profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Provider inbound webhook (Resend/Mailgun-style JSON). Disabled unless
 * AGENT_MAIL_INBOUND_SECRET is seated; the provider must send it as the
 * x-agent-mail-secret header. Routes to the claimed address's inbox.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.AGENT_MAIL_INBOUND_SECRET?.trim();
  if (!secret) return Response.json({ error: "Inbound mail not configured." }, { status: 503 });
  const given = request.headers.get("x-agent-mail-secret") ?? "";
  if (
    given.length !== secret.length ||
    !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(secret))
  ) {
    return Response.json({ error: "Bad secret." }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const to = String(body.to ?? (Array.isArray(body.recipients) ? body.recipients[0] : "") ?? "");
  const ownerKey = ownerForAddress(to);
  if (!ownerKey) return Response.json({ error: "Unknown agent address." }, { status: 404 });
  addMail(ownerKey, {
    direction: "in",
    from: String(body.from ?? "unknown").slice(0, 200),
    to,
    subject: String(body.subject ?? "(no subject)").slice(0, 200),
    body: String(body.text ?? body.body ?? "").slice(0, 10000),
    status: "received",
  });
  return Response.json({ ok: true });
}
