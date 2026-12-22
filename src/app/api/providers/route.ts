import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { resolveSession } from "@/lib/session";
import { findAiProvider, PROVIDER_COOKIE } from "@/lib/ai-providers";
import {
  getStoredProvider, listProviderStatus, removeStoredProvider,
  saveStoredProvider, testProvider,
} from "@/lib/provider-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

export async function GET(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { providers, activeId } = await listProviderStatus();
  return Response.json({ ok: true, providers, activeId });
}

export async function POST(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    action?: string; id?: string; apiKey?: string; model?: string;
    label?: string; baseUrl?: string;
  };

  if (body.action === "select") {
    // Route chat through this provider (id null = back to default/free routing).
    const jar = await cookies();
    if (!body.id) {
      jar.delete(PROVIDER_COOKIE);
      return Response.json({ ok: true, activeId: null });
    }
    const stored = await getStoredProvider(body.id);
    if (!stored) return Response.json({ error: "Save an API key for this provider first." }, { status: 400 });
    jar.set(PROVIDER_COOKIE, body.id, {
      httpOnly: true, secure: true, sameSite: "lax", path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return Response.json({ ok: true, activeId: body.id });
  }

  if (body.action === "test") {
    if (!body.id) return Response.json({ error: "Missing provider id." }, { status: 400 });
    const stored = await getStoredProvider(body.id);
    const def = findAiProvider(body.id);
    const apiKey = body.apiKey?.trim() || stored?.key;
    const baseUrl = body.baseUrl?.trim() || stored?.baseUrl || def?.baseUrl;
    if (!apiKey || !baseUrl) return Response.json({ error: "Save a key (and base URL) first." }, { status: 400 });
    const result = await testProvider(baseUrl, apiKey);
    if (result.verified && stored) await saveStoredProvider(body.id, stored, true);
    return Response.json({ ok: result.verified, verified: result.verified, note: result.note });
  }

  // Save (built-in or custom "Add provider"). Key is tested live, then
  // stored AES-256-GCM encrypted in the httpOnly vault — never returned.
  const isCustom = !body.id || body.id.startsWith("custom-");
  const id = isCustom
    ? body.id && body.id.startsWith("custom-") ? body.id : `custom-${slug(body.label || "provider") || "provider"}`
    : body.id!;
  const def = findAiProvider(id);
  const apiKey = body.apiKey?.trim();
  if (!apiKey) return Response.json({ error: "Paste the provider API key." }, { status: 400 });
  const baseUrl = body.baseUrl?.trim() || def?.baseUrl || "";
  if (!/^https:\/\//.test(baseUrl)) {
    return Response.json({ error: "Base URL must be an https:// OpenAI-compatible endpoint." }, { status: 400 });
  }
  const model = body.model?.trim() || def?.defaultModel || "";
  if (!model) return Response.json({ error: "Enter a model id for this provider." }, { status: 400 });
  const result = await testProvider(baseUrl, apiKey);
  await saveStoredProvider(id, {
    key: apiKey, model, baseUrl,
    label: isCustom ? (body.label?.trim() || id) : def?.label,
  }, result.verified);
  return Response.json({ ok: true, id, verified: result.verified, note: result.note });
}

export async function DELETE(request: NextRequest) {
  const session = await resolveSession(request.headers);
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { id?: string };
  if (!body.id) return Response.json({ error: "Missing provider id." }, { status: 400 });
  await removeStoredProvider(body.id);
  const jar = await cookies();
  if (jar.get(PROVIDER_COOKIE)?.value === body.id) jar.delete(PROVIDER_COOKIE);
  return Response.json({ ok: true });
}
