// HF-BIGTHREE-1 (2026-12-25): Hugging Face explicit tools/models lane.
// Default brain unchanged: Anthony uncensored own/free route. HF is never a
// silent fallback and never relabeled uncensored. HF_TOKEN env only, value
// never returned/logged. Hub search works keyless; router inference needs token.
export const HF_MARKER = "HF-BIGTHREE-1";
const token = () => (process.env.HF_TOKEN || "").trim();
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
    defaultBrain: "anthony-uncensored-own/free-route (unchanged)",
    label: hfSeated() ? "HF SEATED" : "HUB LIVE - HF_TOKEN NOT SEATED",
    error: hfSeated() ? null : "Set HF_TOKEN env in Vercel Production (hub search still keyless)",
  };
}

export async function hfSearch(typeRaw: string, q: string, limitRaw: string) {
  const type = ["models", "datasets", "spaces"].includes(typeRaw) ? typeRaw : "models";
  const limit = Math.min(25, Math.max(1, parseInt(limitRaw || "10", 10) || 10));
  const url = `https://huggingface.co/api/${type}?search=${encodeURIComponent(q)}&limit=${limit}&sort=downloads&direction=-1`;
  const r = await fetch(url, { headers: auth(), cache: "no-store" });
  if (!r.ok) return { status: 502, body: { ok: false, marker: HF_MARKER, engine: "huggingface-hub", error: `HF hub HTTP ${r.status}` } };
  const rows = (await r.json()) as Array<Record<string, unknown>>;
  return { status: 200, body: { ok: true, marker: HF_MARKER, engine: "huggingface-hub", type, q, seated: hfSeated(),
    results: rows.map((m) => ({ id: m.id, downloads: m.downloads ?? null, likes: m.likes ?? null, pipeline: m.pipeline_tag ?? null })) } };
}

export async function hfChat(model: string, prompt: string) {
  if (!hfSeated()) return { status: 502, body: { ok: false, marker: HF_MARKER, engine: "huggingface-router", seated: false,
    error: "HF NOT SEATED - set HF_TOKEN env in Vercel Production. No fallback used." } };
  if (!/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(model)) return { status: 400, body: { ok: false, error: "model must be org/name" } };
  const r = await fetch("https://router.huggingface.co/v1/chat/completions", {
    method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "user", content: prompt.slice(0, 8000) }], max_tokens: 1024 }),
  });
  const j = (await r.json().catch(() => ({}))) as any;
  if (!r.ok) return { status: 502, body: { ok: false, marker: HF_MARKER, engine: "huggingface-router", seated: true,
    error: `HF router HTTP ${r.status}: ${String(j?.error?.message || j?.error || "").slice(0, 300)}` } };
  return { status: 200, body: { ok: true, marker: HF_MARKER, engine: "huggingface-router", seated: true, model,
    reply: j?.choices?.[0]?.message?.content ?? "" } };
}
