"use client";

/**
 * Muse-parity Workspace hub (additive, 2026-12-24).
 * Ideas, Goals, Library/Files, Memory, Schedules, Spaces/Artifacts, Team,
 * Browser, Extensions and Voice in one place.
 *
 * Honest storage label: items are saved in THIS browser (localStorage) only.
 * Account-synced storage needs the deployment database, which /api/health
 * currently reports unreachable/not configured on both brands. Nothing here
 * pretends to sync, send, or run in the background while the tab is closed.
 * Schedules fire a browser Notification only while this page is open.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell, Brain, CalendarClock, Download, FolderOpen, Globe, Layers,
  Lightbulb, Mic, Puzzle, Target, Trash2, Users, Volume2,
} from "lucide-react";

type Kind = "ideas" | "goals" | "library" | "memory" | "schedules" | "spaces" | "team";
interface Item { id: string; title: string; body: string; when?: string; done?: boolean; createdAt: string }
type Store = Record<Kind, Item[]>;

const EMPTY: Store = { ideas: [], goals: [], library: [], memory: [], schedules: [], spaces: [], team: [] };
const KEY = "uncensored-workspace-v1";

const TABS: { id: Kind | "browser" | "extensions" | "voice"; label: string; icon: typeof Lightbulb; hint: string }[] = [
  { id: "ideas", label: "Ideas", icon: Lightbulb, hint: "Capture an idea, then send it to chat to build it." },
  { id: "goals", label: "Goals", icon: Target, hint: "Durable outcomes with progress notes. Check off when done." },
  { id: "library", label: "Library & files", icon: FolderOpen, hint: "Saved docs and files from this device. Text files preview inline." },
  { id: "memory", label: "Memory", icon: Brain, hint: "Facts you want kept. Copy into chat to use them today." },
  { id: "schedules", label: "Schedules", icon: CalendarClock, hint: "Reminders that notify while this page is open." },
  { id: "spaces", label: "Spaces & artifacts", icon: Layers, hint: "HTML/text artifacts with live preview and download." },
  { id: "team", label: "Team", icon: Users, hint: "Roster and lane notes. Live team feed is under Feed / Agent & mail." },
  { id: "browser", label: "Browser", icon: Globe, hint: "Open a page beside your workspace. Some sites block embedding." },
  { id: "extensions", label: "Extensions", icon: Puzzle, hint: "Companion browser extension + desktop pairing files." },
  { id: "voice", label: "Voice", icon: Volume2, hint: "Talk to type, and hear text read aloud." },
];

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    return { ...EMPTY, ...(JSON.parse(raw) as Partial<Store>) };
  } catch { return EMPTY; }
}

export function WorkspaceHub({ brand }: { brand: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("ideas");
  const [store, setStore] = useState<Store>(EMPTY);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [when, setWhen] = useState("");
  const [url, setUrl] = useState("https://example.com");
  const [frameUrl, setFrameUrl] = useState("");
  const [voiceText, setVoiceText] = useState("");
  const [note, setNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const fired = useRef<Set<string>>(new Set());

  useEffect(() => { setStore(load()); }, []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* full/blocked */ } }, [store]);

  // Schedule notifications while the page is open (honest scope, see header).
  useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now();
      for (const s of store.schedules) {
        if (!s.when || s.done || fired.current.has(s.id)) continue;
        if (new Date(s.when).getTime() <= now) {
          fired.current.add(s.id);
          if ("Notification" in window && Notification.permission === "granted") {
            new Notification(`${brand} reminder`, { body: s.title });
          }
          setNote(`Reminder due: ${s.title}`);
        }
      }
    }, 15000);
    return () => clearInterval(t);
  }, [store.schedules, brand]);

  const kind = (TABS.find((t) => t.id === tab) && ["ideas","goals","library","memory","schedules","spaces","team"].includes(tab))
    ? (tab as Kind) : null;
  const items = useMemo(() => (kind ? store[kind] : []), [kind, store]);

  function add() {
    if (!kind || !title.trim()) return;
    const item: Item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: title.trim(), body: body.trim(),
      when: kind === "schedules" && when ? new Date(when).toISOString() : undefined,
      createdAt: new Date().toISOString(),
    };
    setStore((s) => ({ ...s, [kind]: [item, ...s[kind]] }));
    setTitle(""); setBody(""); setWhen("");
  }
  function remove(id: string) {
    if (!kind) return;
    setStore((s) => ({ ...s, [kind]: s[kind].filter((i) => i.id !== id) }));
  }
  function toggle(id: string) {
    if (!kind) return;
    setStore((s) => ({ ...s, [kind]: s[kind].map((i) => (i.id === id ? { ...i, done: !i.done } : i)) }));
  }
  async function onFiles(files: FileList | null) {
    if (!files) return;
    const added: Item[] = [];
    for (const f of Array.from(files).slice(0, 20)) {
      let preview = "";
      if (f.size < 200_000 && /text|json|markdown|csv/.test(f.type || "text")) {
        try { preview = (await f.text()).slice(0, 4000); } catch { preview = ""; }
      }
      added.push({
        id: `${Date.now()}-${f.name}`, title: f.name,
        body: `${f.type || "file"} · ${f.size} bytes${preview ? `\n\n${preview}` : ""}`,
        createdAt: new Date().toISOString(),
      });
    }
    setStore((s) => ({ ...s, library: [...added, ...s.library] }));
    setNote(`${added.length} file(s) saved to Library on this device.`);
  }
  function download(item: Item) {
    const isHtml = /<\s*(html|div|section|main|h1|p)\b/i.test(item.body);
    const blob = new Blob([item.body], { type: isHtml ? "text/html" : "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = item.title.replace(/[^\w.-]+/g, "-") + (isHtml ? ".html" : ".txt");
    a.click(); URL.revokeObjectURL(a.href);
  }
  function dictate() {
    const w = window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null; start: () => void } };
    if (!w.webkitSpeechRecognition) { setNote("Voice input is not supported in this browser."); return; }
    const r = new w.webkitSpeechRecognition(); r.lang = "en-US";
    r.onresult = (e) => setVoiceText((v) => (v ? `${v} ` : "") + e.results[0][0].transcript);
    r.start();
  }
  function speak() {
    if (!("speechSynthesis" in window)) { setNote("Text-to-speech is not supported in this browser."); return; }
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(voiceText || "Nothing to read yet."));
  }

  const active = TABS.find((t) => t.id === tab)!;
  const inputCls = "w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:border-brand/60";
  const btnCls = "inline-flex min-h-11 items-center gap-2 rounded-xl bg-lime-400 px-4 text-sm font-semibold text-black hover:bg-lime-300";
  const ghostCls = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted";

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6 sm:px-5">
      <h1 className="font-display text-2xl font-bold tracking-[0.02em] sm:text-3xl">Workspace</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Ideas, goals, library, memory, schedules, spaces, team, browser, extensions and voice for {brand} —
        saved on <strong>this device</strong> until account sync is switched on. Chat, Feed, Connectors, Remote,
        Notifications and Pricing live in the sidebar.
      </p>
      {note ? <p role="status" className="mt-3 rounded-xl border border-border bg-muted/50 px-3 py-2 text-sm">{note}</p> : null}

      <nav aria-label="Workspace sections" className="mt-5 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          const count = ["ideas","goals","library","memory","schedules","spaces","team"].includes(t.id)
            ? store[t.id as Kind].length : null;
          return (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-pressed={tab === t.id}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-sm font-medium ${tab === t.id ? "border-lime-400 bg-lime-400 text-black" : "border-border hover:bg-muted"}`}>
              <Icon className="size-4" /> {t.label}{count !== null && count > 0 ? ` (${count})` : ""}
            </button>
          );
        })}
      </nav>

      <section className="mt-6">
        <h2 className="text-lg font-semibold">{active.label}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{active.hint}</p>

        {kind ? (
          <>
            <div className="mt-4 grid gap-2.5">
              <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)}
                placeholder={kind === "team" ? "Name / lane" : kind === "schedules" ? "Remind me to…" : "Title"} aria-label="Title" />
              <textarea className={inputCls} rows={kind === "spaces" ? 8 : 3} value={body} onChange={(e) => setBody(e.target.value)}
                placeholder={kind === "spaces" ? "Paste HTML or text for the artifact…" : "Notes (optional)"} aria-label="Notes" />
              {kind === "schedules" ? (
                <input type="datetime-local" className={inputCls} value={when} onChange={(e) => setWhen(e.target.value)} aria-label="When" />
              ) : null}
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btnCls} onClick={add}>Save {active.label.replace(/s$/, "").toLowerCase()}</button>
                {kind === "library" ? (
                  <>
                    <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => void onFiles(e.target.files)} />
                    <button type="button" className={ghostCls} onClick={() => fileRef.current?.click()}>
                      <FolderOpen className="size-4" /> Add files from device
                    </button>
                  </>
                ) : null}
                {kind === "schedules" ? (
                  <button type="button" className={ghostCls} onClick={() => {
                    if ("Notification" in window) void Notification.requestPermission().then((p) => setNote(`Notifications: ${p}`));
                    else setNote("Notifications are not supported in this browser.");
                  }}><Bell className="size-4" /> Allow notifications</button>
                ) : null}
                {kind === "team" ? (
                  <><a className={ghostCls} href="/feed">Open team Feed</a><a className={ghostCls} href="/agent">Agent &amp; mail</a></>
                ) : null}
              </div>
            </div>

            <ul className="mt-5 grid gap-3">
              {items.length === 0 ? <li className="text-sm text-muted-foreground">Nothing here yet.</li> : null}
              {items.map((i) => (
                <li key={i.id} className="rounded-2xl border border-border bg-card/60 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className={`font-medium ${i.done ? "line-through opacity-60" : ""}`}>{i.title}</p>
                    <div className="flex shrink-0 gap-1">
                      {(kind === "goals" || kind === "schedules") ? (
                        <button type="button" className="min-h-11 rounded-lg px-2 text-sm hover:bg-muted" onClick={() => toggle(i.id)}>
                          {i.done ? "Reopen" : "Done"}
                        </button>
                      ) : null}
                      <button type="button" aria-label={`Delete ${i.title}`} className="grid size-11 place-items-center rounded-lg hover:bg-muted" onClick={() => remove(i.id)}>
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                  {i.when ? <p className="mt-1 text-xs text-muted-foreground">{new Date(i.when).toLocaleString()}</p> : null}
                  {i.body ? <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-sm text-muted-foreground">{i.body}</pre> : null}
                  {kind === "spaces" && i.body ? (
                    <>
                      <iframe title={i.title} sandbox="" srcDoc={i.body} className="mt-3 h-64 w-full rounded-xl border border-border bg-white" />
                      <button type="button" className={`${ghostCls} mt-3`} onClick={() => download(i)}>
                        <Download className="size-4" /> Download artifact
                      </button>
                    </>
                  ) : null}
                  {(kind === "ideas" || kind === "memory" || kind === "goals") ? (
                    <a className={`${ghostCls} mt-3`} href={`/?q=${encodeURIComponent(`${i.title}\n${i.body}`)}`}>Send to chat</a>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {tab === "browser" ? (
          <div className="mt-4 grid gap-3">
            <div className="flex flex-wrap gap-2">
              <input className={`${inputCls} min-w-56 flex-1`} value={url} onChange={(e) => setUrl(e.target.value)} aria-label="URL" inputMode="url" />
              <button type="button" className={btnCls} onClick={() => setFrameUrl(/^https?:\/\//.test(url) ? url : `https://${url}`)}>Open here</button>
              <a className={ghostCls} href={/^https?:\/\//.test(url) ? url : `https://${url}`} target="_blank" rel="noreferrer">Open in new tab</a>
            </div>
            <p className="text-sm text-muted-foreground">
              Signed-in browsing runs through the companion extension / Remote pairing — pair a device under{" "}
              <a className="underline" href="/remote">Remote</a>. Sites that block embedding will stay blank here; use the new-tab button.
            </p>
            {frameUrl ? <iframe title="Browser" src={frameUrl} className="h-[70dvh] w-full rounded-2xl border border-border bg-white" /> : null}
          </div>
        ) : null}

        {tab === "extensions" ? (
          <div className="mt-4 grid gap-2.5 text-sm">
            <p className="text-muted-foreground">Install the companion extension (unpacked) or pair a desktop, then approve pairing under Remote.</p>
            {[
              ["/companion/README.md", "Install & pairing guide"],
              ["/companion/extension/manifest.json", "Extension manifest"],
              ["/companion/extension/popup.html", "Extension popup"],
              ["/companion/companion.sh", "Desktop companion (macOS/Linux)"],
              ["/companion/companion.ps1", "Desktop companion (Windows)"],
              ["/companion/obscura-mcp-bridge.mjs", "MCP bridge script"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="flex min-h-11 items-center justify-between rounded-xl border border-border px-3.5 hover:bg-muted">
                {label}<Download className="size-4" />
              </a>
            ))}
            <a className={ghostCls} href="/remote">Pair under Remote</a>
            <a className={ghostCls} href="/connectors">Connectors &amp; MCP</a>
          </div>
        ) : null}

        {tab === "voice" ? (
          <div className="mt-4 grid gap-3">
            <textarea className={inputCls} rows={5} value={voiceText} onChange={(e) => setVoiceText(e.target.value)}
              placeholder="Dictate or type, then hear it read aloud — or send it to chat." aria-label="Voice text" />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnCls} onClick={dictate}><Mic className="size-4" /> Talk to type</button>
              <button type="button" className={ghostCls} onClick={speak}><Volume2 className="size-4" /> Read aloud</button>
              <a className={ghostCls} href={`/?q=${encodeURIComponent(voiceText)}`}>Send to chat</a>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
