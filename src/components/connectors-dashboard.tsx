"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Plug, Search, X } from "lucide-react";
import { toast } from "sonner";

interface Connector {
  id: string;
  name: string;
  category: string;
  domain: string;
  auth: string;
  wired: boolean;
  description: string;
  permissions: string[];
  status: string;
}

const STATUS_LABEL: Record<string, string> = {
  connected: "Connected",
  "connected-env": "Connected",
  "saved-unverified": "Saved — test pending",
  "needs-login": "Needs you to log in",
  "coming-soon": "Coming soon",
};

function Logo({ c }: { c: Connector }) {
  const [failed, setFailed] = useState(false);
  if (!c.domain || failed) {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted font-display text-sm font-semibold text-foreground">
        {c.name.charAt(0)}
      </span>
    );
  }
  return (
    // Nominative service logo via favicon.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://www.google.com/s2/favicons?domain=${c.domain}&sz=64`}
      alt=""
      width={40}
      height={40}
      onError={() => setFailed(true)}
      className="size-10 shrink-0 rounded-xl border border-border bg-white object-contain p-1.5"
    />
  );
}

export function ConnectorsDashboard() {
  const [items, setItems] = useState<Connector[] | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Connector | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch("/api/connectors", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setItems(data.connectors);
      if (selected) {
        setSelected(data.connectors.find((c: Connector) => c.id === selected.id) ?? null);
      }
    } else setItems([]);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (items ?? []).filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q),
    );
    const map = new Map<string, Connector[]>();
    for (const c of list) map.set(c.category, [...(map.get(c.category) ?? []), c]);
    return [...map.entries()];
  }, [items, query]);

  async function connect() {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch("/api/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, apiKey }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) toast.error(data.error ?? "Could not connect.");
      else {
        toast.success(data.note ?? "Connected.");
        setApiKey("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function act(action: "test" | "disconnect") {
    if (!selected) return;
    setBusy(true);
    try {
      const res =
        action === "test"
          ? await fetch("/api/connectors", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: selected.id, action: "test" }),
            })
          : await fetch("/api/connectors", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: selected.id }),
            });
      const data = await res.json().catch(() => ({}));
      toast[res.ok ? "success" : "error"](
        data.note ?? data.error ?? (action === "test" ? "Tested." : "Disconnected."),
      );
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <div className="flex items-center gap-2">
        <Plug className="size-5 text-brand" />
        <h1 className="font-display text-xl font-semibold">Connectors</h1>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Connect your tools. API keys are encrypted server-side and never shown
        again. Trial mode does not block connectors or models.
      </p>
      <label className="mt-4 flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5">
        <Search className="size-4 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search connectors…"
          className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </label>

      {items === null ? (
        <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading connectors…
        </p>
      ) : (
        grouped.map(([category, list]) => (
          <section key={category} className="mt-6">
            <h2 className="font-display text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              {category}
            </h2>
            <div className="mt-2 divide-y divide-border rounded-2xl border border-border bg-card/60">
              {list.map((c) => (
                <div key={c.id} className="flex items-center gap-3 px-3.5 py-3">
                  <Logo c={c} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{c.name}</p>
                    <p className="text-xs text-muted-foreground">{STATUS_LABEL[c.status] ?? c.status}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setSelected(c); setApiKey(""); }}
                    className="min-h-9 shrink-0 rounded-lg border border-border px-3.5 text-sm font-medium text-foreground transition-colors hover:border-brand/50"
                  >
                    {c.status.startsWith("connected") || c.status === "saved-unverified" ? "View" : "Connect"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        ))
      )}

      {selected ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-border bg-background p-5 sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Logo c={selected} />
                <div>
                  <h3 className="font-display text-lg font-semibold">{selected.name}</h3>
                  <p className="text-xs text-muted-foreground">{STATUS_LABEL[selected.status]}</p>
                </div>
              </div>
              <button type="button" aria-label="Close" onClick={() => setSelected(null)} className="rounded-lg border border-border p-2">
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{selected.description}</p>
            <h4 className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Permissions</h4>
            <ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">
              {selected.permissions.map((p) => <li key={p}>{p}</li>)}
            </ul>
            {selected.wired ? (
              <div className="mt-4 space-y-2">
                <label className="block text-sm font-medium" htmlFor="connector-key">
                  API key {selected.id === "hugging-face" ? "(unlocks FLUX/SDXL image models)" : ""}
                </label>
                <input
                  id="connector-key"
                  type="password"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Paste key — encrypted server-side, never in chat"
                  className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-brand/60"
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="button" disabled={busy || !apiKey.trim()} onClick={() => void connect()} className="brand-btn min-h-10 rounded-lg px-4 text-sm font-semibold disabled:opacity-50">
                    {busy ? "Connecting…" : "Connect"}
                  </button>
                  <button type="button" disabled={busy} onClick={() => void act("test")} className="min-h-10 rounded-lg border border-border px-4 text-sm font-medium">Test connection</button>
                  <button type="button" disabled={busy} onClick={() => void act("disconnect")} className="min-h-10 rounded-lg border border-destructive/40 px-4 text-sm font-medium text-destructive">Disconnect</button>
                </div>
              </div>
            ) : (
              <p className="mt-4 rounded-xl border border-border bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground">
                OAuth connect for {selected.name} is coming soon — no fake connected status.
                Core connectors (Supabase, Vercel, GitHub, Hugging Face, Stripe…) are wired now.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
