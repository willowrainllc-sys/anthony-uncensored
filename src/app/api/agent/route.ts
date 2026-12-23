import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { SITE } from "@/lib/branding";
import { callBrowserTool } from "@/lib/browser-tools";
import {
  addMail, defaultPrefs, isOnline, listMail, mailDomain, mailReceiveLive,
  mailSendLive, normalizeHandle, readAgentProfile, registerAddress,
  touchPresence, validateHandle, writeAgentProfile,
  type AgentMailPrefs, type AgentProfile,
} from "@/lib/agent-profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function state(ownerKey: string, user: { name: string; email: string }) {
  const profile = await readAgentProfile(ownerKey);
  if (profile) registerAddress(profile.address, ownerKey);
  return {
    ok: true,
    brand: SITE.brand,
    agentName: SITE.shortName,
    owner: user,
    online: isOnline(ownerKey),
    profile,
    mail: {
      domain: mailDomain(),
      sendLive: mailSendLive(),
      receiveLive: mailReceiveLive(),
      inbox: listMail(ownerKey),
    },
  };
}

export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  touchPresence(session.ownerKey);
  return Response.json(await state(session.ownerKey, session.user));
}

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  touchPresence(session.ownerKey);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");

  if (action === "heartbeat") {
    return Response.json({ ok: true, online: true });
  }

  if (action === "claim") {
    const handle = normalizeHandle(String(body.handle ?? ""));
    const senderName = String(body.senderName ?? "").trim().slice(0, 60) || SITE.shortName;
    const invalid = validateHandle(handle);
    if (invalid) return Response.json({ error: invalid }, { status: 400 });
    const existing = await readAgentProfile(session.ownerKey);
    const profile: AgentProfile = {
      handle,
      senderName,
      address: `${handle}@${mailDomain()}`,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      prefs: existing?.prefs ?? defaultPrefs(),
    };
    if (!(await writeAgentProfile(session.ownerKey, profile))) {
      return Response.json(
        { error: "Profile storage is not configured on this deployment yet." },
        { status: 503 },
      );
    }
    registerAddress(profile.address, session.ownerKey);
    return Response.json(await state(session.ownerKey, session.user));
  }

  if (action === "prefs") {
    const profile = await readAgentProfile(session.ownerKey);
    if (!profile) return Response.json({ error: "Create your agent email first." }, { status: 400 });
    const patch = (body.prefs ?? {}) as Partial<AgentMailPrefs>;
    profile.prefs = {
      forwardToOwner: patch.forwardToOwner ?? profile.prefs.forwardToOwner,
      delegateDrafts: patch.delegateDrafts ?? profile.prefs.delegateDrafts,
      delegateSend: patch.delegateSend ?? profile.prefs.delegateSend,
      paused: patch.paused ?? profile.prefs.paused,
    };
    await writeAgentProfile(session.ownerKey, profile);
    return Response.json(await state(session.ownerKey, session.user));
  }

  if (action === "send") {
    const profile = await readAgentProfile(session.ownerKey);
    if (!profile) return Response.json({ error: "Create your agent email first." }, { status: 400 });
    if (profile.prefs.paused) {
      return Response.json({ error: "Mailbox is paused in your controls." }, { status: 409 });
    }
    const to = String(body.to ?? "").trim();
    const subject = String(body.subject ?? "").trim().slice(0, 200);
    const text = String(body.body ?? "").trim().slice(0, 10000);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !text) {
      return Response.json({ error: "Need a valid to, subject and body." }, { status: 400 });
    }
    if (!mailSendLive()) {
      // Honest draft: never claim delivery without a seated provider.
      addMail(session.ownerKey, {
        direction: "out", from: profile.address, to, subject, body: text, status: "draft",
      });
      return Response.json({
        ...(await state(session.ownerKey, session.user)),
        warning: "Saved as draft — mail sending is not live on this deployment yet.",
      });
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${profile.senderName} <${profile.address}>`,
        to: [to], subject, text,
        reply_to: profile.prefs.forwardToOwner ? session.user.email : profile.address,
      }),
    });
    if (!res.ok) {
      return Response.json({ error: "Mail provider refused the send." }, { status: 502 });
    }
    addMail(session.ownerKey, {
      direction: "out", from: profile.address, to, subject, body: text, status: "sent",
    });
    return Response.json(await state(session.ownerKey, session.user));
  }

  if (action === "browser-preview") {
    const url = String(body.url ?? "").trim();
    if (!url) return Response.json({ error: "Missing url." }, { status: 400 });
    try {
      const snapshot = await callBrowserTool("browser_navigate", { url });
      return Response.json({ ok: true, snapshot });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "Browser preview failed." },
        { status: 400 },
      );
    }
  }

  return Response.json({ error: "Unknown action." }, { status: 400 });
}
