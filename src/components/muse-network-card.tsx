"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Clock, ExternalLink, Loader2, RefreshCw, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import {
  MUSE_NETWORK_MCP_PATH,
  MUSE_NETWORK_SHARE_PATH,
  MUSE_NETWORK_STATUS_LABEL,
  MUSE_NETWORK_STATUS_PATH,
  MUSE_NETWORK_TASKS_PATH,
  museAppLabelForHost,
  type MuseProposal,
} from "@/lib/muse-network-protocol";

/**
 * MUSE-NETWORK-1 — Muse Network connector card, shown on both apps
 * (Anthony Uncensored + FreeChat Uncensored, per-app label from host).
 * Honest status: REVIEW PENDING — submitted Dec 24, 2026, awaiting Muse
 * review, NOT approved and NOT connected. The connect flow explains the
 * steps; task/share proposals wait pending until the user approves or
 * denies them here. Nothing executes or shares externally without
 * approval, and no secrets cross the bridge.
 */
export function MuseNetworkCard() {
  const [appName, setAppName] = useState("Anthony Uncensored");
  const [logoFailed, setLogoFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [proposals, setProposals] = useState<MuseProposal[] | null>(null);
  const [loadNote, setLoadNote] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      const [tasksRes, shareRes] = await Promise.all([
        fetch(MUSE_NETWORK_TASKS_PATH, { cache: "no-store" }),
        fetch(MUSE_NETWORK_SHARE_PATH, { cache: "no-store" }),
      ]);
      if (tasksRes.status === 401 || shareRes.status === 401) {
        setLoadNote("Sign in to see pending Muse Network approvals.");
        setProposals([]);
        return;
      }
      const tasks = (await tasksRes.json().catch(() => ({}))) as { proposals?: MuseProposal[] };
      const shares = (await shareRes.json().catch(() => ({}))) as { proposals?: MuseProposal[] };
      setProposals([...(tasks.proposals ?? []), ...(shares.proposals ?? [])]);
      setLoadNote(null);
    } catch {
      setLoadNote("Could not load pending approvals. Check your connection and retry.");
      setProposals([]);
    }
  }, []);

  useEffect(() => {
    setAppName(museAppLabelForHost(window.location.hostname).appName);
    void load();
  }, [load]);

  async function decide(p: MuseProposal, decision: "approve" | "deny") {
    setBusyId(p.id);
    try {
      const res = await fetch(p.kind === "task" ? MUSE_NETWORK_TASKS_PATH : MUSE_NETWORK_SHARE_PATH, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: p.id, decision }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Decision did not save.");
      toast.success(decision === "approve" ? "Approved and recorded." : "Denied — nothing ran or was shared.");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Decision did not save.");
    } finally {
      setBusyId(null);
    }
  }

  async function proposeTask() {
    if (!title.trim()) return;
    setSending(true);
    try {
      const res = await fetch(MUSE_NETWORK_TASKS_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Proposal did not save.");
      setTitle("");
      toast.success("Saved as pending — approve or deny it below. Nothing runs yet.");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Proposal did not save.");
    } finally {
      setSending(false);
    }
  }

  const pending = (proposals ?? []).filter((p) => p.status === "pending");

  return (
    <section
      aria-label={`Muse Network connector for ${appName}`}
      className="mt-4 rounded-2xl border border-brand/40 bg-card/60 px-4 py-4"
    >
      <div className="flex items-start gap-3">
        {logoFailed ? (
          <span
            aria-hidden
            className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted font-display text-sm font-semibold text-foreground"
          >
            M
          </span>
        ) : (
          // Nominative Muse logo via favicon, same pattern as other connectors.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="https://www.google.com/s2/favicons?domain=agent.meta.ai&sz=64"
            alt="Muse logo"
            width={44}
            height={44}
            onError={() => setLogoFailed(true)}
            className="size-11 shrink-0 rounded-xl border border-border bg-white object-contain p-2"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-semibold text-foreground">Muse Network</h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-muted-foreground">
              <Clock className="size-3.5" aria-hidden />
              {MUSE_NETWORK_STATUS_LABEL}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Connect {appName} with Muse, both ways: propose tasks and shares here, approve or deny
            Muse&apos;s proposals here. Submitted Dec 24, 2026 and awaiting Muse review — not
            approved and not connected yet.
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="brand-btn inline-flex min-h-10 items-center gap-2 rounded-full px-5 text-sm font-semibold"
        >
          <ShieldCheck className="size-4" aria-hidden />
          {open ? "Hide connect steps" : "Connect Muse"}
        </button>
        <a
          href={MUSE_NETWORK_MCP_PATH}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-medium text-foreground transition-colors hover:border-brand/50"
        >
          MCP endpoint
          <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden />
        </a>
        <a
          href={MUSE_NETWORK_STATUS_PATH}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-medium text-foreground transition-colors hover:border-brand/50"
        >
          Bridge status
          <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden />
        </a>
      </div>

      {open ? (
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>
            Muse reviews the {appName} connector (submitted Dec 24, 2026). Until Muse approves
            it, this stays {MUSE_NETWORK_STATUS_LABEL} — no grant is seated and nothing is
            connected.
          </li>
          <li>
            Once approved, you connect from Muse and grant access there; the connector talks to
            this app&apos;s MCP endpoint ({MUSE_NETWORK_MCP_PATH}).
          </li>
          <li>
            Every task or share either side proposes lands here as <strong>pending</strong>. You
            approve or deny each one — nothing runs and nothing is shared without your approval.
          </li>
          <li>Secrets never cross the bridge: no passwords, tokens, API keys or cookies.</li>
        </ol>
      ) : null}

      <div className="mt-4 border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-medium text-foreground">
            Pending approvals{proposals !== null ? ` (${pending.length})` : ""}
          </h3>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border px-3 text-xs font-medium text-foreground transition-colors hover:border-brand/50"
          >
            <RefreshCw className="size-3" aria-hidden /> Refresh
          </button>
        </div>
        {loadNote ? <p className="mt-1.5 text-sm text-muted-foreground">{loadNote}</p> : null}
        {proposals === null ? (
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden /> Loading…
          </p>
        ) : pending.length === 0 && !loadNote ? (
          <p className="mt-1.5 text-sm text-muted-foreground">
            Nothing waiting. Propose a task below and it will wait here for your approval.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {pending.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2.5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{p.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {p.kind === "task" ? "Task" : "Share"} · pending — not{" "}
                    {p.kind === "task" ? "executed" : "shared"}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={busyId === p.id}
                  onClick={() => void decide(p, "approve")}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-3.5 text-sm font-medium text-brand disabled:opacity-50"
                >
                  <Check className="size-3.5" aria-hidden /> Approve
                </button>
                <button
                  type="button"
                  disabled={busyId === p.id}
                  onClick={() => void decide(p, "deny")}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border px-3.5 text-sm font-medium text-foreground disabled:opacity-50"
                >
                  <X className="size-3.5" aria-hidden /> Deny
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Propose a task for Muse…"
            aria-label="Propose a task for Muse"
            maxLength={160}
            className="min-h-10 min-w-0 flex-1 rounded-full border border-border bg-card px-4 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-brand/60"
          />
          <button
            type="button"
            disabled={sending || !title.trim()}
            onClick={() => void proposeTask()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-medium text-foreground transition-colors hover:border-brand/50 disabled:opacity-50"
          >
            {sending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
            Send for approval
          </button>
        </div>
      </div>
    </section>
  );
}
