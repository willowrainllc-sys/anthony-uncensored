"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Bell, Check, CircleX, Fingerprint, List, Mail, Monitor,
  MoreHorizontal, Pause, RotateCw, Send, ShieldCheck, X,
} from "lucide-react";
import { toast } from "sonner";
import { SITE } from "@/lib/branding";
import { ProfileAvatar, useAvatarId } from "@/components/avatar-picker";
import { AVATAR_LINEUP } from "@/lib/avatar-lineup";
import { cn } from "@/lib/utils";

interface Prefs { forwardToOwner: boolean; delegateDrafts: boolean; delegateSend: boolean; paused: boolean }
interface Profile { handle: string; senderName: string; address: string; createdAt: string; prefs: Prefs }
interface MailRow { id: string; direction: string; from: string; to: string; subject: string; body: string; at: string; status: string }
interface State {
  agentName: string; online: boolean; profile: Profile | null;
  owner: { name: string; email: string };
  mail: { domain: string; sendLive: boolean; receiveLive: boolean; inbox: MailRow[] };
}
interface Snapshot { title?: string; url?: string; finalUrl?: string; text?: string; links?: { text: string; href: string }[] }

const accent = SITE.isFreechat
  ? "bg-lime-400 text-black hover:bg-lime-300"
  : "bg-blue-600 text-white hover:bg-blue-500";
const card = SITE.isFreechat
  ? "rounded-none border-lime-400/40 bg-[#111112]"
  : "rounded-3xl border-blue-300/40 bg-blue-600/5";
const heading = SITE.isFreechat ? "font-mono uppercase tracking-widest text-lime-400" : "font-display";

const TABS = [
  { id: "overview", label: "Overview", icon: List },
  { id: "approvals", label: "Approvals", icon: ShieldCheck },
  { id: "browser", label: "Browser", icon: Monitor },
  { id: "identity", label: "Identity", icon: Fingerprint },
  { id: "mail", label: "Mail", icon: Mail },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function AgentProfile() {
  const [state, setState] = useState<State | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [handle, setHandle] = useState("");
  const [senderName, setSenderName] = useState(SITE.shortName);
  const [to, setTo] = useState(""); const [subject, setSubject] = useState(""); const [body, setBody] = useState("");
  const [url, setUrl] = useState("https://example.com");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const avatarId = useAvatarId();
  const character = AVATAR_LINEUP.find((a) => a.id === avatarId);
  // Computer-browser task state (own UI, brand-styled)
  const [browserStatus, setBrowserStatus] = useState<"idle" | "starting" | "open" | "stopped" | "handed-back">("idle");
  const [menuOpen, setMenuOpen] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/agent", { cache: "no-store" });
    if (!res.ok) { setSignedIn(false); return; }
    setSignedIn(true); setState(await res.json());
  }, []);

  useEffect(() => {
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (tabParam && TABS.some((x) => x.id === tabParam)) setTab(tabParam as Tab);
    void load();
    const t = setInterval(() => {
      void fetch("/api/agent", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "heartbeat" }),
      }).catch(() => undefined);
    }, 30000);
    return () => clearInterval(t);
  }, [load]);

  async function post(payload: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch("/api/agent", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(data.error || "Something failed."); return data; }
      if (data.warning) toast.warning(data.warning);
      if (data.profile !== undefined) setState(data);
      return data;
    } finally { setBusy(false); }
  }

  async function runBrowser(target: string, push = true) {
    const dest = /^https?:\/\//i.test(target.trim()) ? target.trim() : `https://${target.trim()}`;
    setUrl(dest); setBrowserStatus("starting"); setMenuOpen(false);
    abortRef.current?.abort();
    const ctl = new AbortController(); abortRef.current = ctl;
    try {
      const res = await fetch("/api/agent", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "browser-preview", url: dest }), signal: ctl.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.snapshot) { toast.error(data.error || "Browser could not open that page."); setBrowserStatus("idle"); return; }
      setSnapshot(data.snapshot); setBrowserStatus("open");
      if (push) { setHistory((h) => [...h.slice(0, historyIdx + 1), dest]); setHistoryIdx((i) => i + 1); }
    } catch {
      if (!ctl.signal.aborted) { toast.error("Browser task failed."); setBrowserStatus("idle"); }
    }
  }
  function stopTask() {
    abortRef.current?.abort(); setSnapshot(null); setBrowserStatus("stopped"); setMenuOpen(false);
    toast("Browser task stopped.");
  }
  function handBack() {
    if (browserStatus === "handed-back") { setBrowserStatus(snapshot ? "open" : "idle"); return; }
    abortRef.current?.abort(); setBrowserStatus("handed-back"); setMenuOpen(false);
    toast("Handed back — you're in control of the browser.");
  }
  function goHistory(delta: number) {
    const next = historyIdx + delta;
    if (next < 0 || next >= history.length) return;
    setHistoryIdx(next); void runBrowser(history[next], false);
  }

  if (signedIn === false) {
    return <p className="mt-6 text-sm"><a className="font-semibold underline" href="/auth/sign-in">Sign in</a> to see your agent profile.</p>;
  }
  if (!state) return <p className="mt-6 text-sm text-muted-foreground">Loading agent…</p>;

  const profile = state.profile;
  const initial = SITE.shortName.charAt(0).toUpperCase();

  return (
    <div className="mt-6">
      {/* Profile header: avatar, name, online */}
      <div className="flex flex-col items-center text-center">
        <div className={cn("flex size-24 items-center justify-center overflow-hidden rounded-full border text-4xl font-bold", card, heading)}>
          <ProfileAvatar size={96} fallback={initial} />
        </div>
        {character ? <p className="mt-1 text-xs text-muted-foreground">{character.name} · your character</p> : null}
        <h2 className={cn("mt-3 text-3xl font-bold", heading)}>{profile?.senderName || SITE.shortName}</h2>
        <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
          <span className={cn("size-2.5 rounded-full", state.online ? "bg-emerald-500" : "bg-zinc-400")} />
          {state.online ? "online" : "away"} · {SITE.name}
        </p>
        {profile ? <p className="mt-1 font-mono text-sm">{profile.address}</p> : null}
      </div>

      {/* Tabs */}
      <nav aria-label="Agent" className={cn("mt-6 flex justify-between border p-1.5", card)}>
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setTab(id)} aria-label={label} aria-pressed={tab === id}
            className={cn("flex min-h-11 flex-1 items-center justify-center gap-1.5 px-2 text-xs font-medium sm:text-sm",
              SITE.isFreechat ? "rounded-none" : "rounded-full",
              tab === id ? accent : "text-muted-foreground hover:bg-muted")}>
            <Icon className="size-4" /><span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </nav>

      {tab === "overview" && (
        <section className={cn("mt-4 border p-4 text-sm", card)}>
          <h3 className={cn("font-semibold", heading)}>Your agent</h3>
          <ul className="mt-2 grid gap-2 text-muted-foreground">
            <li>Owner: {state.owner.name} ({state.owner.email})</li>
            <li>Agent email: {profile ? profile.address : "not created yet — Mail tab"}</li>
            <li>Mail sending: {state.mail.sendLive ? "live" : "not live yet (drafts only)"} · Receiving: {state.mail.receiveLive ? "live" : "not live yet"}</li>
            <li>Approvals: write actions always wait for your Allow/Deny card.</li>
          </ul>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <a href="/connectors" className="flex min-h-11 items-center justify-center border border-border px-3 font-medium">Connectors</a>
            <a href="/remote" className="flex min-h-11 items-center justify-center border border-border px-3 font-medium">Remote browser</a>
          </div>
        </section>
      )}

      {tab === "approvals" && (
        <section className={cn("mt-4 border p-4 text-sm", card)}>
          <h3 className={cn("flex items-center gap-2 font-semibold", heading)}><Bell className="size-4" /> You&apos;re in control</h3>
          <p className="mt-2 text-muted-foreground">
            Specific agent actions (sending mail, connector writes, browser clicks)
            wait for your Allow/Deny card with the exact arguments shown — never
            auto-allowed. You can see everything your agent sends in its inbox,
            pause the mailbox anytime, and disconnect connectors in Settings.
          </p>
          <a href="/notifications" className={cn("mt-4 flex min-h-11 items-center justify-center px-4 font-semibold", accent)}>
            Open approvals &amp; notifications
          </a>
        </section>
      )}

      {tab === "browser" && (
        <section className="mt-4" aria-label={`${SITE.name} browser`}>
          {/* Computer-browser chrome: close · task pill · Hand back · menu */}
          <div className={cn("border p-3", card, SITE.isFreechat ? "bg-black" : "bg-slate-950 text-white")}>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Close browser" onClick={() => setTab("overview")}
                className={cn("flex size-11 shrink-0 items-center justify-center border border-white/25 text-white hover:bg-white/10", SITE.isFreechat ? "rounded-none" : "rounded-full")}>
                <X className="size-5" />
              </button>
              <span className={cn("flex min-h-11 min-w-0 flex-1 items-center truncate border border-white/15 bg-white/10 px-3 text-sm text-white/90", SITE.isFreechat ? "rounded-none font-mono" : "rounded-full")}>
                {browserStatus === "starting" ? "1 browser task" : snapshot?.finalUrl || snapshot?.url || "In-app browser"}
              </span>
              <button type="button" onClick={handBack}
                className={cn("min-h-11 shrink-0 px-3 text-sm font-bold sm:px-4", SITE.isFreechat ? "rounded-none" : "rounded-full", accent)}>
                {browserStatus === "handed-back" ? "Give to agent" : "Hand back"}
              </button>
              <div className="relative shrink-0">
                <button type="button" aria-label="Browser options" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}
                  className={cn("flex size-11 items-center justify-center border border-white/25 text-white hover:bg-white/10", SITE.isFreechat ? "rounded-none" : "rounded-full")}>
                  <MoreHorizontal className="size-5" />
                </button>
                {menuOpen ? (
                  <div className={cn("absolute right-0 z-10 mt-2 w-48 border border-white/20 bg-neutral-900 p-1.5 shadow-2xl", SITE.isFreechat ? "rounded-none" : "rounded-2xl")}>
                    <button type="button" onClick={stopTask}
                      className={cn("flex min-h-11 w-full items-center gap-2 px-3 text-left font-semibold text-red-400 hover:bg-white/10", SITE.isFreechat ? "rounded-none" : "rounded-xl")}>
                      <CircleX className="size-5" /> Stop task
                    </button>
                    <a href="/remote" className={cn("flex min-h-11 w-full items-center px-3 text-sm text-white/85 hover:bg-white/10", SITE.isFreechat ? "rounded-none" : "rounded-xl")}>
                      Pair real Chrome (Remote)
                    </a>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Address bar */}
            <div className={cn("mt-3 flex items-center gap-1 border border-white/15 bg-white/10 p-1", SITE.isFreechat ? "rounded-none" : "rounded-full")}>
              <button type="button" aria-label="Back" disabled={historyIdx <= 0} onClick={() => goHistory(-1)}
                className="flex size-10 shrink-0 items-center justify-center text-white disabled:opacity-30"><ArrowLeft className="size-5" /></button>
              <button type="button" aria-label="Forward" disabled={historyIdx >= history.length - 1} onClick={() => goHistory(1)}
                className="flex size-10 shrink-0 items-center justify-center text-white disabled:opacity-30"><ArrowRight className="size-5" /></button>
              <input value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Web address" placeholder="Web address"
                onKeyDown={(e) => { if (e.key === "Enter") void runBrowser(url); }}
                className="min-h-10 min-w-0 flex-1 bg-transparent px-1 font-mono text-sm text-white outline-none placeholder:text-white/40" />
              <button type="button" aria-label="Reload" onClick={() => void runBrowser(snapshot?.finalUrl || url, false)}
                className="flex size-10 shrink-0 items-center justify-center text-white"><RotateCw className={cn("size-5", browserStatus === "starting" && "animate-spin")} /></button>
            </div>
          </div>

          {/* Page / hero with the user's chosen character */}
          <div className={cn("mt-3 border p-4", card)}>
            {snapshot && (browserStatus === "open" || browserStatus === "handed-back") ? (
              <>
                <p className="font-semibold">{snapshot.title || "Untitled page"}</p>
                <p className="mt-1 truncate font-mono text-xs text-muted-foreground">{snapshot.finalUrl || snapshot.url}</p>
                <p className="mt-2 line-clamp-[12] whitespace-pre-wrap text-sm text-muted-foreground">{snapshot.text}</p>
                {snapshot.links?.length ? (
                  <ul className="mt-3 grid gap-1 text-sm">
                    {snapshot.links.slice(0, 8).map((l, i) => (
                      <li key={i}><button className="underline" onClick={() => void runBrowser(l.href)}>{l.text || l.href}</button></li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : (
              <div className="flex flex-col items-center py-6 text-center">
                <div className={cn("flex size-36 items-center justify-center overflow-hidden rounded-full border text-6xl font-bold", card, heading)}>
                  <ProfileAvatar size={144} fallback={initial} />
                </div>
                <h3 className={cn("mt-4 text-2xl font-bold", heading)}>{profile?.senderName || SITE.shortName}</h3>
                <p className="mt-1 text-lg font-semibold">{SITE.name} Browser</p>
                <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground" role="status">
                  <span className={cn("size-2.5 rounded-full", browserStatus === "starting" ? "animate-pulse bg-amber-400" : browserStatus === "stopped" ? "bg-red-400" : "bg-emerald-500")} />
                  {browserStatus === "starting" ? "Starting browser…"
                    : browserStatus === "stopped" ? "Task stopped"
                    : browserStatus === "handed-back" ? "You're in control — type a web address above"
                    : character ? `${character.name} is ready — type a web address above` : "Ready — type a web address above"}
                </p>
                {!character ? (
                  <a href="/account" className="mt-3 text-sm font-medium underline">Pick your 3D character in Profile</a>
                ) : null}
              </div>
            )}
            <button type="button" disabled={browserStatus === "starting"}
              className={cn("mt-3 flex min-h-11 w-full items-center justify-center px-4 font-semibold disabled:opacity-50", SITE.isFreechat ? "rounded-none" : "rounded-full", accent)}
              onClick={() => void runBrowser(url)}>
              {browserStatus === "starting" ? "Starting browser…" : browserStatus === "handed-back" ? "Open address" : "Open browser"}
            </button>
            <p className="mt-2 text-xs text-muted-foreground">
              Built-in browser preview: readable page snapshot, no JavaScript or logged-in
              session. For your real Chrome, pair the Remote extension.
            </p>
          </div>
        </section>
      )}

      {tab === "identity" && (
        <section className={cn("mt-4 border p-4 text-sm", card)}>
          <h3 className={cn("font-semibold", heading)}>Identity</h3>
          <ul className="mt-2 grid gap-2 text-muted-foreground">
            <li>Signed in as {state.owner.email}</li>
            <li>Agent address: {profile?.address ?? "not created"}</li>
            <li>Sender name: {profile?.senderName ?? SITE.shortName}</li>
          </ul>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <a href="/account" className="flex min-h-11 items-center justify-center border border-border px-3 font-medium">Profile &amp; settings</a>
            <a href="/verify" className="flex min-h-11 items-center justify-center border border-border px-3 font-medium">Age verification</a>
          </div>
        </section>
      )}

      {tab === "mail" && (
        <section className="mt-4 grid gap-4">
          {!profile ? (
            <div className={cn("border p-4", card)}>
              <h3 className={cn("text-lg font-bold", heading)}>Create an email for {SITE.shortName}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Choose how your agent appears to others. It will be able to send and
                receive email using its own address once mail is live on this deployment.
              </p>
              <label className="mt-4 block text-sm font-medium">Email</label>
              <div className="mt-1 flex items-center border border-border bg-background px-3">
                <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="youragent"
                  className="min-h-11 min-w-0 flex-1 bg-transparent font-mono text-sm outline-none" aria-label="Agent handle" />
                <span className="shrink-0 font-mono text-sm text-muted-foreground">@{state.mail.domain}</span>
                {handle.length >= 3 ? <Check className="ml-2 size-4 shrink-0 text-emerald-500" /> : null}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">This address cannot be changed later.</p>
              <label className="mt-4 block text-sm font-medium">Sender name</label>
              <input value={senderName} onChange={(e) => setSenderName(e.target.value)}
                className="mt-1 min-h-11 w-full border border-border bg-background px-3 text-sm" aria-label="Sender name" />
              <p className="mt-1 text-xs text-muted-foreground">This name appears in emails your agent sends. You can change it later.</p>
              <button disabled={busy || handle.length < 3}
                className={cn("mt-4 flex min-h-11 w-full items-center justify-center px-4 font-semibold disabled:opacity-50", accent)}
                onClick={() => void post({ action: "claim", handle, senderName })}>
                Create
              </button>
            </div>
          ) : (
            <>
              <div className={cn("border p-4 text-sm", card)}>
                <h3 className={cn("text-lg font-bold", heading)}>{SITE.shortName}&apos;s got mail</h3>
                <p className="mt-1 font-mono">{profile.address}</p>
                <p className="mt-2 text-muted-foreground">
                  Delegate your emails: forward mail to your agent to give it context,
                  or ask it to reach out to resolve an issue. You&apos;re in control —
                  see everything it sends below, pause anytime.
                </p>
                {!state.mail.sendLive || !state.mail.receiveLive ? (
                  <p className="mt-2 border border-amber-400/50 p-2 text-xs">
                    Honest status: sending {state.mail.sendLive ? "live" : "not live yet"} ·
                    receiving {state.mail.receiveLive ? "live" : "not live yet"}.
                    Until the mail provider is seated, sends save as drafts and no
                    inbound mail arrives. Nothing is faked.
                  </p>
                ) : null}
                <div className="mt-4 grid gap-2">
                  {([
                    ["forwardToOwner", "Forward copies to my email"],
                    ["delegateDrafts", "Agent may draft replies (I approve)"],
                    ["delegateSend", "Agent may send on its own"],
                    ["paused", "Pause mailbox"],
                  ] as [keyof Prefs, string][]).map(([key, label]) => (
                    <label key={key} className="flex min-h-11 items-center justify-between gap-3 border border-border px-3">
                      <span>{label}</span>
                      <input type="checkbox" checked={profile.prefs[key]} className="size-5"
                        onChange={(e) => void post({ action: "prefs", prefs: { [key]: e.target.checked } })} />
                    </label>
                  ))}
                </div>
              </div>

              <div className={cn("border p-4", card)}>
                <h3 className={cn("font-semibold", heading)}>Send as {profile.senderName}</h3>
                <div className="mt-3 grid gap-2">
                  <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="to@example.com" aria-label="To"
                    className="min-h-11 border border-border bg-background px-3 text-sm" />
                  <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" aria-label="Subject"
                    className="min-h-11 border border-border bg-background px-3 text-sm" />
                  <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Message" aria-label="Message" rows={4}
                    className="border border-border bg-background px-3 py-2 text-sm" />
                  <button disabled={busy || profile.prefs.paused}
                    className={cn("flex min-h-11 items-center justify-center gap-2 px-4 font-semibold disabled:opacity-50", accent)}
                    onClick={async () => { await post({ action: "send", to, subject, body }); setSubject(""); setBody(""); }}>
                    {profile.prefs.paused ? <><Pause className="size-4" /> Paused</> : <><Send className="size-4" /> {state.mail.sendLive ? "Send" : "Save draft"}</>}
                  </button>
                </div>
              </div>

              <div className={cn("border p-4", card)}>
                <h3 className={cn("font-semibold", heading)}>Agent inbox</h3>
                {state.mail.inbox.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">No mail yet.</p>
                ) : (
                  <ul className="mt-2 grid gap-2">
                    {state.mail.inbox.map((m) => (
                      <li key={m.id} className="border border-border p-3 text-sm">
                        <p className="font-medium">{m.subject} <span className="text-xs text-muted-foreground">· {m.status} · {new Date(m.at).toLocaleString()}</span></p>
                        <p className="text-xs text-muted-foreground">{m.direction === "in" ? `From ${m.from}` : `To ${m.to}`}</p>
                        <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-muted-foreground">{m.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
