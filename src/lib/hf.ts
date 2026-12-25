// HF-LABELS-1 (2026-12-25): Hugging Face explicit tools/models lane, app-labeled keys.
// Default brain unchanged: Anthony uncensored own/free route. HF is never a
// silent fallback and never relabeled uncensored. Env value never returned/logged.
// Anthony Uncensored project seats HF_TOKEN_ANTHONY_UNCENSORED; FreeChat project
// seats HF_TOKEN_FREECHAT_UNCENSORED (same repo, separate Vercel projects).
// Plain HF_TOKEN still works as fallback in either project. Hub search keyless.
export const HF_MARKER = "HF-LABELS-1";
const appHint = () =>
  `${process.env.NEXT_PUBLIC_APP_NAME || ""} ${process.env.APP_NAME || ""} ${process.env.VERCEL_PROJECT_PRODUCTION_URL || ""} ${process.env.VERCEL_URL || ""}`.toLowerCase();
export const hfEnvNames = (): string[] =>
  appHint().includes("freechat")
    ? ["HF_TOKEN_FREECHAT_UNCENSORED", "HF_TOKEN_ANTHONY_UNCENSORED", "HF_TOKEN"]
    : ["HF_TOKEN_ANTHONY_UNCENSORED", "HF_TOKEN_FREECHAT_UNCENSORED", "HF_TOKEN"];
export const hfEnvName = (): string =>
  hfEnvNames().find((n) => (process.env[n] || "").trim().length > 0) || hfEnvNames()[0];
const token = () => (process.env[hfEnvName()] || "").trim();
export const hfSeated = () => token().length > 0;
const auth = (): Record<string, string> => (hfSeated() ? { Authorization: `Bearer ${token()}` } : {});

export async function hfStatus() {
  let hubReachable = false;
  try {
    const r = await fetch("https://huggingface.co/api/models?limit=1", { headers: auth(), cache: "no-store" });
    hubReachable = r.status === 200;
  } catch { hubReachable = false; }
  return {
    ok: true, marker: HF_MARKER, engine: "huggingface-tools", seated: hfSeated(), hubReachable,
    envName: hfEnvName(), envNames: hfEnvNames(),
    defaultBrain: "anthony-uncensored-own/free-route (unchanged)",
    label: hfSeated() ? `HF SEATED (${hfEnvName()})` : `HUB LIVE - ${hfEnvName()} NOT SEATED`,
    error: hfSeated() ? null : `Set ${hfEnvName()} env in Vercel Production (HF_TOKEN fallback also accepted; hub search still keyless)`,
  };
}

export async function hfSearch(typeRaw: string, q: string, limitRaw: string) {
  const type = ["models", "datasets", "spaces"].includes(typeRaw) ? typeRaw : "models";
  const limit = Math.min(25, Math.max(1, parseInt(limitRaw || "10", 10) || 10));
  const url = `https://huggingface.co/api/${type}?search=${encodeURIComponent(q)}&limit=${limit}&sort=downloads&direction=-1`;
  const r = await fetch(url, { headers: auth(), cache: "no-store" });
  if (!r.ok) return { status: 502, body: { ok: false, marker: HF_MARKER, engine: "huggingface-hub", error: `HF hub HTTP ${r.status}` } };
  const rows = (await r.json()) as Array<Record<string, unknown>>;
  return { status: 200, body: { ok: true, marker: HF_MARKER, engine: "huggingface-hub", type, q, seated: hfSeated(), envName: hfEnvName(),
    results: rows.map((m) => ({ id: m.id, downloads: m.downloads ?? null, likes: m.likes ?? null, pipeline: m.pipeline_tag ?? null })) } };
}

export async function hfChat(model: string, prompt: string) {
  if (!hfSeated()) return { status: 502, body: { ok: false, marker: HF_MARKER, engine: "huggingface-router", seated: false, envName: hfEnvName(),
    error: `HF NOT SEATED - set ${hfEnvName()} env in Vercel Production (HF_TOKEN fallback also accepted). No fallback used.` } };
  if (!/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(model)) return { status: 400, body: { ok: false, error: "model must be org/name" } };
  const r = await fetch("https://router.huggingface.co/v1/chat/completions", {
    method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "user", content: prompt.slice(0, 8000) }], max_tokens: 1024 }),
  });
  const j = (await r.json().catch(() => ({}))) as any;
  if (!r.ok) return { status: 502, body: { ok: false, marker: HF_MARKER, engine: "huggingface-router", seated: true, envName: hfEnvName(),
    error: `HF router HTTP ${r.status}: ${String(j?.error?.message || j?.error || "").slice(0, 300)}` } };
  return { status: 200, body: { ok: true, marker: HF_MARKER, engine: "huggingface-router", seated: true, envName: hfEnvName(), model,
    reply: j?.choices?.[0]?.message?.content ?? "" } };
}
