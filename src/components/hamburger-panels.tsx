"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft, Check, ChevronDown, ChevronRight, Eye, EyeOff, Lock,
  Plus, Power, Settings2, Trash2, X,
} from "lucide-react";
import { SITE } from "@/lib/branding";
import { cn } from "@/lib/utils";

/**
 * Hamburger panels: Provider (Ideavo-style connect-provider list) and MCP
 * (Global scope, Enabled/Available, power/settings/add/delete).
 * Same features both apps; accent follows brand — Anthony blue, FreeChat lime.
 */
const accent = SITE.isFreechat
  ? "bg-lime-400 text-black hover:bg-lime-300"
  : "bg-blue-600 text-white hover:bg-blue-500";
const accentText = SITE.isFreechat ? "text-lime-500" : "text-blue-500";
/** Distinct per-brand look (not an Ideavo copy): Anthony = blue/silver
 *  glass, rounded, Orbitron-ish headings; FreeChat = black/lime, square
 *  corners, mono labels — Joe's design language. */
const sheetCls = SITE.isFreechat
  ? "rounded-none border border-lime-400/40 bg-[#0a0a0a] text-zinc-100 shadow-[0_0_40px_rgba(163,230,53,0.15)]"
  : "rounded-t-3xl border border-blue-300/40 bg-slate-50/95 text-slate-900 shadow-[0_0_40px_rgba(59,130,246,0.25)] backdrop-blur dark:bg-slate-950/95 dark:text-slate-50 sm:rounded-3xl";
const titleCls = SITE.isFreechat
  ? "font-mono uppercase tracking-widest text-lime-400"
  : "font-semibold tracking-wide text-blue-700 dark:text-blue-300";
const rowHover = SITE.isFreechat ? "hover:bg-lime-400/10" : "hover:bg-blue-600/10";

function Sheet({ title, onClose, children, action }: {
  title: string; onClose: () => void; children: React.ReactNode; action?: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-label={title}>
      <div className={cn("flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden", sheetCls)}>
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <button type="button" onClick={onClose} aria-label="Back" className="rounded-md p-1.5 hover:bg-muted">
            <ArrowLeft className="size-5" />
          </button>
          <h2 className={cn("flex-1 text-center text-base", titleCls)}>{title}</h2>
          {action ?? <span className="w-8" />}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>
  );
}

const inputCls = "h-11 w-full min-w-0 rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring";
const btnCls = "inline-flex h-10 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium disabled:opacity-50";

/* ---------------- Provider panel ---------------- */

interface ProviderStatus {
  id: string; label: string; baseUrl: string; model: string; keyUrl: string;
  note?: string; custom: boolean; connected: boolean; verified: boolean; active: boolean;
}

export function ProviderPanel({ onClose }: { onClose: () => void }) {
  const [providers, setProviders] = useState<ProviderStatus[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ apiKey: "", model: "", label: "", baseUrl: "" });
  const [showKey, setShowKey] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/providers", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setError(data.error || "Sign in to connect providers."); setProviders([]); return; }
    setProviders(data.providers);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function post(body: Record<string, unknown>) {
    const res = await fetch("/api/providers", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    return { res, data: await res.json().catch(() => ({})) };
  }

  async function save(p: ProviderStatus | null) {
    const id = p?.id ?? "custom";
    setBusy(`save:${id}`); setError("");
    const { res, data } = await post({
      id: p?.id, apiKey: form.apiKey, model: form.model || p?.model,
      label: form.label, baseUrl: form.baseUrl || p?.baseUrl,
    });
    setBusy("");
    if (!res.ok) { setError(data.error || "Could not save."); return; }
    setNote((n) => ({ ...n, [data.id]: data.note || "Saved encrypted." }));
    setForm({ apiKey: "", model: "", label: "", baseUrl: "" });
    setAdding(false); setOpenId(data.id);
    await load();
  }

  async function act(p: ProviderStatus, action: "test" | "select" | "deselect" | "remove") {
    setBusy(`${action}:${p.id}`); setError("");
    if (action === "remove") {
      await fetch("/api/providers", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: p.id }) });
    } else {
      const { res, data } = await post({ action: action === "deselect" ? "select" : action, id: action === "deselect" ? null : p.id });
      if (!res.ok) setError(data.error || "Action failed.");
      if (data.note) setNote((n) => ({ ...n, [p.id]: data.note }));
    }
    setBusy("");
    await load();
  }

  const keyField = (p: ProviderStatus | null) => (
    <div className="space-y-2 rounded-lg bg-muted/50 p-3">
      {!p && (
        <>
          <input className={inputCls} placeholder="Provider name" value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })} />
          <input className={inputCls} placeholder="Base URL (https://…/v1)" value={form.baseUrl}
            onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
        </>
      )}
      <label className="block text-xs font-medium text-muted-foreground">
        {p ? `${p.label} API key` : "API key"}
      </label>
      <div className="relative">
        <input className={cn(inputCls, "pr-10")} type={showKey ? "text" : "password"}
          placeholder={`Enter your ${p?.label ?? "provider"} API Key`} autoComplete="off"
          value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
        <button type="button" aria-label="Show key" onClick={() => setShowKey(!showKey)}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground">
          {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      <input className={inputCls} placeholder={`Model (default ${p?.model ?? "model-id"})`}
        value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
      {p?.note && <p className="text-xs text-muted-foreground">{p.note}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy !== "" || !form.apiKey.trim()}
          onClick={() => void save(p)} className={cn(btnCls, accent)}>
          {busy.startsWith("save") ? "Testing…" : "Save"}
        </button>
        {p?.connected && (
          <>
            <button type="button" disabled={busy !== ""} onClick={() => void act(p, "test")}
              className={cn(btnCls, "border hover:bg-muted")}>Test</button>
            {p.active ? (
              <button type="button" disabled={busy !== ""} onClick={() => void act(p, "deselect")}
                className={cn(btnCls, "border hover:bg-muted")}>Stop using for chat</button>
            ) : (
              <button type="button" disabled={busy !== ""} onClick={() => void act(p, "select")}
                className={cn(btnCls, "border hover:bg-muted")}>Use for chat</button>
            )}
            <button type="button" disabled={busy !== ""} onClick={() => void act(p, "remove")}
              className={cn(btnCls, "text-red-500 hover:bg-muted")} aria-label={`Remove ${p.label}`}>
              <Trash2 className="size-4" />
            </button>
          </>
        )}
        {p?.keyUrl && (
          <a href={p.keyUrl} target="_blank" rel="noreferrer" className={cn("text-xs font-medium underline", accentText)}>
            Get a key
          </a>
        )}
      </div>
      {p && note[p.id] && <p className="text-xs text-muted-foreground">{note[p.id]}</p>}
      <p className="text-[11px] text-muted-foreground">Keys are encrypted server-side (AES-256-GCM, httpOnly vault) and never shown again.</p>
    </div>
  );

  return (
    <Sheet title="Provider" onClose={onClose} action={
      <button type="button" onClick={() => { setAdding(!adding); setOpenId(null); }}
        className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-muted">
        <Lock className="size-3.5" /> Add provider
      </button>
    }>
      <p className="pb-2 text-xs text-muted-foreground">
        Bring your own AI provider for {SITE.name}. Save a key, test it, then “Use for chat” routes
        your messages through that provider/model. Default free routing stays when none is active.
      </p>
      {error && <p className="pb-2 text-sm text-red-500">{error}</p>}
      {adding && <div className="pb-3">{keyField(null)}</div>}
      {providers === null ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Loading providers…</p>
      ) : (
        <ul className="divide-y">
          {providers.map((p) => (
            <li key={p.id} className="py-1">
              <button type="button" className={cn("flex h-12 w-full min-w-0 items-center gap-3 rounded-md px-2 text-left", rowHover)}
                onClick={() => { setOpenId(openId === p.id ? null : p.id); setAdding(false); }}>
                <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-md text-xs font-bold",
                  SITE.isFreechat ? "bg-lime-400/15 text-lime-500" : "bg-blue-600/10 text-blue-500")}>
                  {p.label.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {p.active ? `Active for chat · ${p.model}` : p.connected ? `${p.verified ? "Verified" : "Saved"} · ${p.model}` : p.model}
                  </span>
                </span>
                {p.active && <Check className={cn("size-4 shrink-0", accentText)} />}
                {openId === p.id ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                  : <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
              </button>
              {openId === p.id && keyField(p)}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

/* ---------------- MCP panel ---------------- */

interface McpStatus {
  id: string; label: string; blurb: string; url: string | null;
  transport: "http" | "stdio" | "builtin"; enabled: boolean; custom: boolean;
  urlOverride: boolean;
  hasKey: boolean; keyHint?: string; toolsHint: string;
}

export function McpPanel({ onClose }: { onClose: () => void }) {
  const [servers, setServers] = useState<McpStatus[] | null>(null);
  const [scope, setScope] = useState("Global");
  const [settingsId, setSettingsId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [tools, setTools] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ label: "", url: "", apiKey: "", blurb: "" });

  const load = useCallback(async () => {
    const res = await fetch("/api/mcp", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setError(data.error || "Sign in to manage MCP servers."); setServers([]); return; }
    setServers(data.servers); setScope(data.scope || "Global");
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function post(body: Record<string, unknown>) {
    const res = await fetch("/api/mcp", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    return { res, data: await res.json().catch(() => ({})) };
  }

  async function toggle(s: McpStatus) {
    setBusy(`toggle:${s.id}`);
    await post({ action: "toggle", id: s.id, enabled: !s.enabled });
    setBusy(""); await load();
  }

  async function test(s: McpStatus) {
    setBusy(`test:${s.id}`); setError("");
    const { res, data } = await post({ action: "tools", id: s.id });
    setBusy("");
    if (!res.ok) { setTools((t) => ({ ...t, [s.id]: data.error || "Could not reach server." })); return; }
    const names = (data.tools as { name: string }[]).map((t) => t.name);
    setTools((t) => ({ ...t, [s.id]: `${data.count} agent tools live: ${names.slice(0, 12).join(", ")}${names.length > 12 ? "…" : ""}` }));
  }

  async function saveSettings(s: McpStatus) {
    setBusy(`settings:${s.id}`); setError("");
    const { res, data } = await post({ action: "settings", id: s.id, url: form.url, apiKey: form.apiKey });
    setBusy("");
    if (!res.ok) { setError(data.error || "Could not save settings."); return; }
    setForm({ label: "", url: "", apiKey: "", blurb: "" });
    await load();
  }

  async function add() {
    setBusy("add"); setError("");
    const { res, data } = await post({ action: "add", ...form });
    setBusy("");
    if (!res.ok) { setError(data.error || "Could not add server."); return; }
    setForm({ label: "", url: "", apiKey: "", blurb: "" }); setAdding(false);
    await load();
  }

  async function remove(s: McpStatus) {
    setBusy(`remove:${s.id}`);
    await fetch("/api/mcp", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: s.id }) });
    setBusy(""); setSettingsId(null); await load();
  }

  const row = (s: McpStatus) => (
    <li key={s.id} className="py-1">
      <div className={cn("flex min-h-12 w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5", rowHover)}>
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-md text-xs font-bold",
          SITE.isFreechat ? "bg-lime-400/15 text-lime-500" : "bg-blue-600/10 text-blue-500")}>
          {s.label.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{s.label}{s.custom ? " · custom" : ""}</span>
          <span className="block truncate text-xs text-muted-foreground">{s.blurb}</span>
          <span className="block truncate text-[11px] text-muted-foreground">
            {s.transport === "builtin" && (!s.url || s.url === "builtin://browser") ? "Built-in browser · tools live when on" : s.transport === "stdio" && !s.url ? "Local stdio" : s.url}{s.hasKey ? " · key saved" : ""}
          </span>
        </span>
        <button type="button" aria-label={`${s.label} settings`}
          onClick={() => { setSettingsId(settingsId === s.id ? null : s.id); setForm({ label: "", url: s.urlOverride ? (s.url ?? "") : "", apiKey: "", blurb: "" }); }}
          className="rounded-md p-2 text-muted-foreground hover:bg-background">
          <Settings2 className="size-4" />
        </button>
        <button type="button" aria-label={`${s.enabled ? "Disable" : "Enable"} ${s.label}`}
          aria-pressed={s.enabled} disabled={busy !== ""} onClick={() => void toggle(s)}
          className={cn("rounded-full p-2", s.enabled ? accent : "border text-muted-foreground hover:bg-background")}>
          <Power className="size-4" />
        </button>
      </div>
      {settingsId === s.id && (
        <div className="space-y-2 rounded-lg bg-muted/50 p-3">
          <p className="text-xs text-muted-foreground">{s.toolsHint}</p>
          {s.keyHint && <p className="text-xs text-muted-foreground">{s.keyHint}</p>}
          <input className={inputCls} placeholder={s.transport === "builtin" ? "Optional hosted Playwright endpoint (https://…/mcp) — blank = built-in" : "Endpoint override (https://…/mcp) — blank = default"} value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })} />
          <input className={inputCls} type="password" autoComplete="off"
            placeholder={s.hasKey ? "API key saved — paste to replace" : "API key / token (optional)"}
            value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy !== ""} onClick={() => void saveSettings(s)} className={cn(btnCls, accent)}>
              Save settings
            </button>
            <button type="button" disabled={busy !== "" || !s.enabled} onClick={() => void test(s)}
              className={cn(btnCls, "border hover:bg-muted")}>
              {busy === `test:${s.id}` ? "Loading tools…" : "Test · list agent tools"}
            </button>
            <button type="button" disabled={busy !== ""} onClick={() => void remove(s)}
              className={cn(btnCls, "text-red-500 hover:bg-muted")}>
              <Trash2 className="size-4" /> {s.custom ? "Delete" : "Disconnect"}
            </button>
          </div>
          {tools[s.id] && <p className="break-words text-xs text-muted-foreground">{tools[s.id]}</p>}
          <p className="text-[11px] text-muted-foreground">
            In chat: <code>/mcp {s.id} &lt;tool&gt; {"{}"}</code> — write tools ask for approval first.
          </p>
        </div>
      )}
    </li>
  );

  const enabled = servers?.filter((s) => s.enabled) ?? [];
  const available = servers?.filter((s) => !s.enabled) ?? [];

  return (
    <Sheet title="MCP" onClose={onClose} action={
      <button type="button" onClick={() => setAdding(!adding)}
        className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-muted">
        <Plus className="size-3.5" /> Add
      </button>
    }>
      <div className="flex items-center gap-2 pb-2">
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", accent)}>{scope}</span>
        <span className="text-xs text-muted-foreground">Enabled servers give the agent tools in every chat.</span>
      </div>
      {error && <p className="pb-2 text-sm text-red-500">{error}</p>}
      {adding && (
        <div className="mb-3 space-y-2 rounded-lg bg-muted/50 p-3">
          <input className={inputCls} placeholder="Server name" value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })} />
          <input className={inputCls} placeholder="MCP endpoint (https://…/mcp)" value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })} />
          <input className={inputCls} type="password" autoComplete="off" placeholder="API key / token (optional)"
            value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
          <button type="button" disabled={busy !== "" || !form.label.trim() || !form.url.trim()}
            onClick={() => void add()} className={cn(btnCls, accent)}>Add MCP server</button>
        </div>
      )}
      {servers === null ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Loading MCP servers…</p>
      ) : (
        <>
          <h3 className="pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Enabled</h3>
          {enabled.length ? <ul className="divide-y">{enabled.map(row)}</ul>
            : <p className="py-2 text-sm text-muted-foreground">None enabled — flip a power switch below.</p>}
          <h3 className="pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Available</h3>
          {available.length ? <ul className="divide-y">{available.map(row)}</ul>
            : <p className="py-2 text-sm text-muted-foreground">Everything is enabled.</p>}
        </>
      )}
      <button type="button" onClick={onClose} className="mt-4 inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline">
        <X className="size-3.5" /> Close
      </button>
    </Sheet>
  );
}
