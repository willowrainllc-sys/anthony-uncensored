"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  KeyRound,
  Loader2,
  Plug,
  RefreshCw,
  Search,
  SearchX,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { MuseNetworkCard } from "@/components/muse-network-card";
import { VisionBridgeCard } from "./vision-bridge-card"; // BRIDGE-1

interface ConnectorToolStatus {
  id: string;
  connectorId: string;
  name: string;
  description: string;
  write: boolean;
  connected: boolean;
  mcpUrl: string | null;
  blockedReason: string | null;
}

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
  connectMethod?: "oauth" | "api-key" | "blocked";
  oauthReady?: boolean;
  logoUrl?: string | null;
  authType?: string;
  missingEnv?: string[];
  redirectUris?: string[];
  setupChecklist?: string[];
  blockedReason?: string | null;
  toolIds?: string[];
  mcpUrl?: string | null;
  apiKeyUrl?: string | null;
  accountLabel?: string | null;
}

type BusyAction = "connect" | "test" | "disconnect" | null;

function isConnected(c: Connector): boolean {
  return c.status === "connected" || c.status === "connected-env";
}

/** Connected for the whole workspace — nothing for the user to undo here. */
function isWorkspaceConnected(c: Connector): boolean {
  return c.status === "connected-env";
}

function isSaved(c: Connector): boolean {
  return c.status === "saved-unverified";
}

/**
 * Friendly, user-facing status. Internal statuses (including the one for
 * an OAuth login that is not switched on yet) never surface setup jargon:
 * the row just invites the user to tap Connect, and the detail sheet
 * explains in plain words what happens next.
 */
function statusLabel(c: Connector): string {
  switch (c.status) {
    case "connected":
    case "connected-env":
      return "Connected";
    case "saved-unverified":
      return "Saved — test pending";
    case "needs-setup":
      return "Setup needed";
    case "blocked":
      return "Blocked";
    case "coming-soon":
      return "Coming soon";
    default:
      return "Not connected";
  }
}

function statusRank(c: Connector): number {
  if (isConnected(c)) return 0;
  if (isSaved(c)) return 1;
  return 2;
}

function Logo({ c, large = false }: { c: Connector; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const box = large ? "size-14 rounded-2xl text-lg" : "size-11 rounded-xl text-sm";
  if (!c.domain || failed) {
    return (
      <span
        aria-hidden
        className={`flex ${box} shrink-0 items-center justify-center border border-border bg-muted font-display font-semibold text-foreground`}
      >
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
      width={large ? 56 : 44}
      height={large ? 56 : 44}
      onError={() => setFailed(true)}
      className={`${box} shrink-0 border border-border bg-white object-contain ${large ? "p-2.5" : "p-2"}`}
    />
  );
}

function StatusChip({ c }: { c: Connector }) {
  if (isConnected(c)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-2.5 py-1 text-xs font-medium text-brand">
        <Check className="size-3.5" aria-hidden />
        Connected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-muted-foreground">
      {isSaved(c) ? <Clock className="size-3.5" aria-hidden /> : null}
      {statusLabel(c)}
    </span>
  );
}

function RowSubtitle({ c }: { c: Connector }) {
  if (isConnected(c)) {
    return (
      <span className="flex min-w-0 items-center gap-1 text-xs font-medium text-brand">
        <Check className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">
          Connected{c.accountLabel ? ` · ${c.accountLabel}` : ""}
        </span>
      </span>
    );
  }
  if (isSaved(c)) {
    return (
      <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
        <Clock className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">
          Saved — test pending{c.accountLabel ? ` · ${c.accountLabel}` : ""}
        </span>
      </span>
    );
  }
  return (
    <span className="block truncate text-xs text-muted-foreground">
      {c.description}
    </span>
  );
}

function SkeletonRows() {
  return (
    <div aria-busy="true" aria-label="Loading connectors">
      {[0, 1].map((section) => (
        <section key={section} className="mt-6">
          <div className="h-3 w-24 animate-pulse rounded-full bg-muted" />
          <div className="mt-2 divide-y divide-border rounded-2xl border border-border bg-card/60">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-3 px-3.5 py-3">
                <div className="size-11 shrink-0 animate-pulse rounded-xl bg-muted" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3.5 w-1/3 animate-pulse rounded-full bg-muted" />
                  <div className="h-3 w-2/3 animate-pulse rounded-full bg-muted" />
                </div>
                <div className="h-9 w-20 shrink-0 animate-pulse rounded-full bg-muted" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function ConnectorsDashboard() {
  const [items, setItems] = useState<Connector[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [shop, setShop] = useState("");
  const [busy, setBusy] = useState<BusyAction>(null);
  const [tools, setTools] = useState<ConnectorToolStatus[]>([]);
  const [toolsError, setToolsError] = useState(false);
  const [toolBusy, setToolBusy] = useState<string | null>(null);

  // The open sheet always reflects the latest loaded state for that
  // connector, so Connect / Test / Disconnect update it in place.
  const selected = useMemo(
    () => items?.find((c) => c.id === selectedId) ?? null,
    [items, selectedId],
  );

  const load = useCallback(async () => {
    setLoading(true);
    const [connectorsResult, toolsResult] = await Promise.allSettled([
      fetch("/api/connectors", { cache: "no-store" }),
      fetch("/api/connectors/tools", { cache: "no-store" }),
    ]);

    try {
      if (connectorsResult.status === "rejected") throw new Error("network");
      const res = connectorsResult.value;
      const data = (await res.json().catch(() => ({}))) as {
        connectors?: Connector[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.connectors)) {
        throw new Error(
          res.status === 401
            ? "Sign in to see your connectors."
            : (data.error ?? "Could not load connectors."),
        );
      }
      setItems(data.connectors);
      setLoadError(null);
    } catch (e) {
      setLoadError(
        e instanceof Error && e.message !== "network"
          ? e.message
          : "Could not load connectors. Check your connection and try again.",
      );
    }

    // Agent tools are a bonus section: a failure there never blanks the
    // connector list, it just shows its own small retry note.
    try {
      if (toolsResult.status === "rejected") throw new Error("network");
      const toolRes = toolsResult.value;
      if (!toolRes.ok) throw new Error("tools");
      const toolData = (await toolRes.json().catch(() => ({}))) as {
        tools?: ConnectorToolStatus[];
      };
      setTools(Array.isArray(toolData.tools) ? toolData.tools : []);
      setToolsError(false);
    } catch {
      setToolsError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const error = params.get("error");
    if (connected) toast.success("Connected.");
    if (error) {
      toast.error(
        error.endsWith("-setup")
          ? "One-tap login for that connector is being finished. If it offers an API key, you can connect with that instead — or check back soon."
          : error.endsWith("-shop")
            ? "Enter your shop name first, then connect."
            : error.endsWith("-signin")
              ? "Sign in first, then connect."
              : "Connection did not finish. Tap Connect to try again.",
      );
    }
    if (connected || error) window.history.replaceState(null, "", "/connectors");
    void load();
  }, [load]);

  // Bottom-sheet manners: Escape closes, page behind does not scroll.
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId(null);
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedId]);

  const connectedCount = useMemo(
    () => (items ?? []).filter(isConnected).length,
    [items],
  );
  const savedCount = useMemo(() => (items ?? []).filter(isSaved).length, [items]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (items ?? []).filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q),
    );
    const map = new Map<string, Connector[]>();
    for (const c of list) map.set(c.category, [...(map.get(c.category) ?? []), c]);
    return [...map.entries()].map(
      ([category, listForCategory]) =>
        [
          category,
          [...listForCategory].sort((a, b) => statusRank(a) - statusRank(b)),
        ] as const,
    );
  }, [items, query]);

  const visibleTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tools;
    return tools.filter(
      (tool) =>
        tool.id.toLowerCase().includes(q) ||
        tool.name.toLowerCase().includes(q) ||
        tool.connectorId.toLowerCase().includes(q),
    );
  }, [tools, query]);

  function openConnector(c: Connector) {
    setSelectedId(c.id);
    setApiKey("");
    setShop("");
  }

  function closeSheet() {
    setSelectedId(null);
    setApiKey("");
  }

  async function connectWithKey() {
    if (!selected || !apiKey.trim()) return;
    setBusy("connect");
    try {
      const res = await fetch("/api/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, apiKey }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        verified?: boolean;
        note?: string;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Could not connect.");
        return;
      }
      // A saved-but-unverified key is never announced as connected.
      if (data.verified === false) {
        toast.warning(data.note ?? "Saved — test pending.");
      } else {
        toast.success(data.note ?? "Connected.");
      }
      setApiKey("");
      await load();
    } catch {
      toast.error("Could not connect. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function act(action: "test" | "disconnect") {
    if (!selected) return;
    if (
      action === "disconnect" &&
      !window.confirm(
        `Disconnect ${selected.name}? The agent will no longer be able to use it until you reconnect.`,
      )
    ) {
      return;
    }
    setBusy(action);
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
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        note?: string;
        error?: string;
      };
      // The test endpoint answers 200 with ok:false when a saved key
      // does not verify — that is a warning, not a success.
      const succeeded = res.ok && data.ok !== false;
      toast[succeeded ? "success" : "error"](
        data.note ??
          data.error ??
          (action === "test"
            ? succeeded
              ? "Connection verified."
              : "Test did not pass yet."
            : "Disconnected."),
      );
      await load();
    } catch {
      toast.error(
        action === "test"
          ? "Could not run the test. Check your connection and try again."
          : "Could not disconnect. Check your connection and try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function runTool(tool: ConnectorToolStatus) {
    if (
      tool.write &&
      !window.confirm(
        `Run “${tool.name}”? This is a write action and will run with no arguments.`,
      )
    ) {
      return;
    }
    setToolBusy(tool.id);
    try {
      // Two-step write approval: first POST returns 409 + a server-minted
      // token bound to the exact tool/args; confirm, then re-POST it.
      let res = await fetch("/api/connectors/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: tool.id, args: {} }),
      });
      if (res.status === 409) {
        const challenge = (await res.json().catch(() => ({}))) as {
          approvalToken?: string;
        };
        if (!challenge.approvalToken) throw new Error("Approval unavailable.");
        res = await fetch("/api/connectors/tools", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tool: tool.id,
            args: {},
            approvalToken: challenge.approvalToken,
          }),
        });
      }
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      const succeeded = res.ok && data.ok !== false;
      toast[succeeded ? "success" : "error"](
        succeeded ? `${tool.name} verified.` : (data.error ?? `${tool.name} is blocked.`),
      );
    } catch {
      toast.error("Could not run that tool. Check your connection and try again.");
    } finally {
      setToolBusy(null);
    }
  }

  const searching = query.trim().length > 0;
  const noMatches = items !== null && grouped.length === 0;

  return (
    <div className="mx-auto box-border w-full min-w-0 max-w-3xl overflow-x-clip px-3 py-6 sm:px-4">
      {/* Header + connected summary */}
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-brand/30 bg-brand/10 text-brand">
          <Plug className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-xl font-semibold text-foreground">
            Connectors
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Connect your tools, then just ask in chat. Log in at the provider,
            pick your workspace, grant permissions, and come back connected.
          </p>
        </div>
      </div>

      {items !== null ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand/10 px-3 py-1.5 text-xs font-medium text-brand">
            <Check className="size-3.5" aria-hidden />
            {connectedCount === 0
              ? "Nothing connected yet"
              : `${connectedCount} connected`}
          </span>
          {savedCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-3 py-1.5 text-xs font-medium text-muted-foreground">
              <Clock className="size-3.5" aria-hidden />
              {savedCount} saved — test pending
            </span>
          ) : null}
          <span className="inline-flex items-center rounded-full border border-border bg-card/60 px-3 py-1.5 text-xs font-medium text-muted-foreground">
            {items.length} connectors available
          </span>
          {loading ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden /> Refreshing…
            </span>
          ) : null}
        </div>
      ) : null}

      <MuseNetworkCard />

      <VisionBridgeCard />

      {/* Search */}
      <label className="mt-4 flex items-center gap-2 rounded-2xl border border-border bg-card px-3.5 py-3 transition-colors focus-within:border-brand/60">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search connectors…"
          aria-label="Search connectors"
          className="w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
        {searching ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery("")}
            className="shrink-0 rounded-full border border-border p-1 text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        ) : null}
      </label>

      {/* Refresh failed but we still have a list: keep it, offer retry. */}
      {loadError && items !== null ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-destructive/40 bg-card/60 px-4 py-3">
          <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden />
          <p className="min-w-0 flex-1 text-sm text-foreground">{loadError}</p>
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-medium text-foreground transition-colors hover:border-brand/50 disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden />
            Retry
          </button>
        </div>
      ) : null}

      {items === null && loading ? (
        <SkeletonRows />
      ) : items === null && loadError ? (
        <div className="mt-6 rounded-2xl border border-border bg-card/60 px-5 py-10 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-destructive/40 bg-muted/50 text-destructive">
            <AlertCircle className="size-5" aria-hidden />
          </span>
          <h2 className="mt-3 font-display text-base font-semibold text-foreground">
            Connectors did not load
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            {loadError}
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="brand-btn mt-4 inline-flex min-h-10 items-center gap-2 rounded-full px-5 text-sm font-semibold disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="size-4" aria-hidden />
            )}
            Retry
          </button>
        </div>
      ) : noMatches ? (
        <div className="mt-6 rounded-2xl border border-border bg-card/60 px-5 py-10 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border bg-muted/50 text-muted-foreground">
            {searching ? (
              <SearchX className="size-5" aria-hidden />
            ) : (
              <Plug className="size-5" aria-hidden />
            )}
          </span>
          <h2 className="mt-3 font-display text-base font-semibold text-foreground">
            {searching ? `No connectors match “${query.trim()}”` : "No connectors yet"}
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            {searching
              ? "Try a different name, category, or what the tool does."
              : "Connectors will appear here as they become available."}
          </p>
          {searching ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="mt-4 inline-flex min-h-10 items-center rounded-full border border-border px-5 text-sm font-medium text-foreground transition-colors hover:border-brand/50"
            >
              Clear search
            </button>
          ) : null}
        </div>
      ) : (
        grouped.map(([category, list]) => (
          <section key={category} className="mt-6">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                {category}
              </h2>
              <span className="text-xs text-muted-foreground">
                {list.filter(isConnected).length > 0
                  ? `${list.filter(isConnected).length} of ${list.length} connected`
                  : list.length}
              </span>
            </div>
            <div className="mt-2 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card/60">
              {list.map((c) => {
                const connected = isConnected(c);
                const saved = isSaved(c);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openConnector(c)}
                    aria-label={`${connected || saved ? "View" : "Connect"} ${c.name}`}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/60"
                  >
                    <Logo c={c} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {c.name}
                      </span>
                      <RowSubtitle c={c} />
                    </span>
                    {connected || saved ? (
                      <span className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-border px-3.5 text-sm font-medium text-foreground">
                        View
                        <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
                      </span>
                    ) : (
                      <span className="brand-btn inline-flex min-h-9 shrink-0 items-center rounded-full px-4 text-sm font-semibold">
                        Connect
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}

      {/* Agent tools */}
      {items !== null && (visibleTools.length > 0 || toolsError) ? (
        <section className="mt-8">
          <div className="flex items-center gap-2">
            <Wrench className="size-4 text-brand" aria-hidden />
            <h2 className="font-display text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Agent tools
            </h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            What the chat agent can do once a connector is connected — try
            “list my GitHub repos”. Write tools always ask for approval first.
          </p>
          {toolsError && visibleTools.length === 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card/60 px-4 py-3">
              <p className="min-w-0 flex-1 text-sm text-muted-foreground">
                Agent tools did not load.
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={() => void load()}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-medium text-foreground transition-colors hover:border-brand/50 disabled:opacity-50"
              >
                <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden />
                Retry
              </button>
            </div>
          ) : (
            <div className="mt-2 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card/60">
              {visibleTools.map((tool) => {
                const connector = (items ?? []).find((c) => c.id === tool.connectorId);
                const savedOnly = connector ? isSaved(connector) : false;
                return (
                  <div key={tool.id} className="flex items-center gap-3 px-3.5 py-3">
                    {connector ? (
                      <Logo c={connector} />
                    ) : (
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground">
                        <Wrench className="size-4" aria-hidden />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {tool.name}
                        <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">
                          {tool.id}
                        </span>
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {tool.connected ? (
                          <span className="inline-flex items-center gap-1">
                            {savedOnly ? (
                              <Clock className="size-3.5 shrink-0" aria-hidden />
                            ) : (
                              <Check className="size-3.5 shrink-0 text-brand" aria-hidden />
                            )}
                            {savedOnly ? "Saved — test pending" : "Connected"}
                            {tool.write ? " · write, approval required" : " · read"}
                            {tool.mcpUrl ? " · agent-ready" : ""}
                          </span>
                        ) : (
                          `Connect ${connector?.name ?? tool.connectorId} first`
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!tool.connected || toolBusy === tool.id}
                      onClick={() => void runTool(tool)}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-medium text-foreground transition-colors hover:border-brand/50 disabled:opacity-50"
                    >
                      {toolBusy === tool.id ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" aria-hidden />
                          Testing…
                        </>
                      ) : (
                        "Test"
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* Detail bottom sheet / modal */}
      {selected ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${selected.name} connector`}
          onClick={closeSheet}
        >
          <div
            className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-border bg-background p-5 pb-7 shadow-2xl sm:rounded-3xl sm:pb-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              aria-hidden
              className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-muted sm:hidden"
            />
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Logo c={selected} large />
                <div className="min-w-0">
                  <h3 className="truncate font-display text-lg font-semibold text-foreground">
                    {selected.name}
                  </h3>
                  <p className="truncate text-xs text-muted-foreground">
                    {selected.category}
                  </p>
                  <div className="mt-1.5">
                    <StatusChip c={selected} />
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={closeSheet}
                className="shrink-0 rounded-full border border-border p-2 text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            {isConnected(selected) ? (
              <p className="mt-4 flex items-center gap-2 rounded-2xl border border-brand/30 bg-brand/10 px-3.5 py-3 text-sm text-foreground">
                <Check className="size-4 shrink-0 text-brand" aria-hidden />
                <span>
                  Connected
                  {selected.accountLabel ? (
                    <>
                      {" as "}
                      <span className="font-medium">{selected.accountLabel}</span>
                    </>
                  ) : null}
                  {isWorkspaceConnected(selected)
                    ? " for this workspace — ready to use in chat."
                    : " — ready to use in chat."}
                </span>
              </p>
            ) : isSaved(selected) ? (
              <p className="mt-4 flex items-center gap-2 rounded-2xl border border-border bg-muted/50 px-3.5 py-3 text-sm text-muted-foreground">
                <Clock className="size-4 shrink-0" aria-hidden />
                <span>
                  Saved{selected.accountLabel ? ` as ${selected.accountLabel}` : ""},
                  but not verified yet. Tap Test connection to check it.
                </span>
              </p>
            ) : null}

            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              {selected.description}
            </p>

            {selected.permissions.length > 0 ? (
              <>
                <h4 className="mt-5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <ShieldCheck className="size-3.5 text-brand" aria-hidden />
                  Permissions
                </h4>
                <ul className="mt-2 space-y-1.5">
                  {selected.permissions.map((p) => (
                    <li
                      key={p}
                      className="flex items-start gap-2 text-sm text-muted-foreground"
                    >
                      <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}

            {/* Exact block: no fake connect for Lovable/Replit/Hue. */}
            {selected.connectMethod === "blocked" && selected.blockedReason ? (
              <div className="mt-5 rounded-2xl border border-border bg-muted/50 px-4 py-3.5">
                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <AlertCircle className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  {selected.name} cannot connect yet
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {selected.blockedReason}
                </p>
              </div>
            ) : null}

            {/* Shopify needs the shop host before the grant can start. */}
            {selected.id === "shopify" && selected.oauthReady ? (
              <div className="mt-5">
                <label className="text-sm font-medium text-foreground" htmlFor="shopify-shop">
                  Your shop name
                </label>
                <input
                  id="shopify-shop"
                  autoComplete="off"
                  value={shop}
                  onChange={(e) => setShop(e.target.value)}
                  placeholder="mystore or mystore.myshopify.com"
                  className="mt-2 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-brand/60"
                />
              </div>
            ) : null}

            {/* One-tap provider login, ready to go. */}
            {selected.connectMethod === "oauth" &&
            selected.oauthReady &&
            !isWorkspaceConnected(selected) ? (
              <div className="mt-5">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  You will log in at {selected.name}, pick your account or
                  workspace, review permissions, and grant access. You come
                  back here connected — no key to paste.
                  {selected.mcpUrl ? " Agent tools unlock after the grant." : ""}
                </p>
                <a
                  href={`/api/connectors/oauth/${selected.id}/start${selected.id === "shopify" && shop.trim() ? `?shop=${encodeURIComponent(shop.trim())}` : ""}`}
                  aria-disabled={selected.id === "shopify" && !shop.trim()}
                  onClick={(e) => {
                    if (selected.id === "shopify" && !shop.trim()) {
                      e.preventDefault();
                      toast.error("Enter your shop name first, then connect.");
                    }
                  }}
                  className="brand-btn mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full px-5 text-sm font-semibold sm:w-auto"
                >
                  {isConnected(selected) || isSaved(selected)
                    ? `Reconnect ${selected.name}`
                    : `Connect ${selected.name}`}
                </a>
              </div>
            ) : null}

            {/* One-tap login not switched on yet: plain words only, with
                the API-key fallback below when one exists. */}
            {selected.connectMethod === "oauth" &&
            !selected.oauthReady &&
            !isConnected(selected) &&
            !isSaved(selected) ? (
              <div className="mt-5 rounded-2xl border border-brand/30 bg-brand/10 px-4 py-3.5">
                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <Sparkles className="size-4 shrink-0 text-brand" aria-hidden />
                  One-tap {selected.name} login is being finished
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Soon you will be able to log in at {selected.name}, pick your
                  workspace, grant permissions, and come back here connected —
                  no key to paste.
                  {selected.apiKeyUrl
                    ? " Want to use it now? Connect with an API key below instead."
                    : " Check back soon — Connect will light up here as soon as it is ready."}
                </p>
              </div>
            ) : null}

            {/* API-key connect: the main path for key-based connectors,
                the fallback/alternative everywhere a key page exists. */}
            {!isWorkspaceConnected(selected) &&
            selected.connectMethod !== "blocked" &&
            (selected.connectMethod !== "oauth" || selected.apiKeyUrl) ? (
              <div className="mt-5 rounded-2xl border border-border bg-card/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    className="flex items-center gap-1.5 text-sm font-medium text-foreground"
                    htmlFor="connector-key"
                  >
                    <KeyRound className="size-4 text-brand" aria-hidden />
                    {selected.connectMethod === "oauth"
                      ? selected.oauthReady
                        ? "Or connect with an API key"
                        : "Connect with an API key"
                      : isConnected(selected) || isSaved(selected)
                        ? "Replace API key"
                        : "Connect with an API key"}
                    {selected.id === "hugging-face"
                      ? " (unlocks FLUX/SDXL image models)"
                      : ""}
                  </label>
                  {selected.apiKeyUrl ? (
                    <a
                      href={selected.apiKeyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
                    >
                      Get a key
                      <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  ) : null}
                </div>
                <input
                  id="connector-key"
                  type="password"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && apiKey.trim() && busy === null) {
                      void connectWithKey();
                    }
                  }}
                  placeholder={
                    selected.id === "wix"
                      ? "Paste accountId:apiKey — never paste keys in chat"
                      : selected.id === "plaid"
                        ? "Paste Plaid access_token — never paste keys in chat"
                        : selected.id === "shopify"
                          ? "Or paste shop:access-token — never paste keys in chat"
                          : "Paste key — never paste keys in chat"
                  }
                  className="mt-3 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-brand/60"
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  Encrypted server-side and never shown again.
                </p>
                <button
                  type="button"
                  disabled={busy !== null || !apiKey.trim()}
                  onClick={() => void connectWithKey()}
                  className="brand-btn mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold disabled:opacity-50 sm:w-auto"
                >
                  {busy === "connect" ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                      Connecting…
                    </>
                  ) : isConnected(selected) || isSaved(selected) ? (
                    "Save new key"
                  ) : (
                    `Connect ${selected.name}`
                  )}
                </button>
              </div>
            ) : null}

            {/* Owner setup checklist: exact missing env names (never
                values), both-domain redirect URIs, and agent tools. */}
            {(selected.setupChecklist?.length || selected.toolIds?.length) ? (
              <div className="mt-5 rounded-2xl border border-border bg-card/60 p-4">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Wrench className="size-3.5 text-brand" aria-hidden />
                  Setup checklist
                </h4>
                {selected.missingEnv && selected.missingEnv.length > 0 ? (
                  <p className="mt-2 break-words font-mono text-xs text-muted-foreground">
                    Missing env: {selected.missingEnv.join(", ")}
                  </p>
                ) : null}
                {selected.redirectUris && selected.redirectUris.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {selected.redirectUris.map((uri) => (
                      <li key={uri} className="break-all font-mono text-xs text-muted-foreground">
                        {uri}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <ul className="mt-2 space-y-1.5">
                  {(selected.setupChecklist ?? []).map((step) => (
                    <li key={step} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <ChevronRight className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
                {selected.toolIds && selected.toolIds.length > 0 ? (
                  <p className="mt-3 break-words font-mono text-xs text-muted-foreground">
                    Agent tools: {selected.toolIds.join(", ")}
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* Test / Disconnect only when there is a saved connection
                of the user's own to act on. */}
            {(isConnected(selected) || isSaved(selected)) &&
            !isWorkspaceConnected(selected) ? (
              <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void act("test")}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium text-foreground transition-colors hover:border-brand/50 disabled:opacity-50"
                >
                  {busy === "test" ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <RefreshCw className="size-4" aria-hidden />
                  )}
                  {busy === "test" ? "Testing…" : "Test connection"}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void act("disconnect")}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full border border-destructive/40 px-4 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                >
                  {busy === "disconnect" ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : null}
                  {busy === "disconnect" ? "Disconnecting…" : "Disconnect"}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
