"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Newspaper, Pencil, RefreshCw, MessageSquare, Plug, MonitorSmartphone, Settings, Radio } from "lucide-react";
import { toast } from "sonner";

interface Card { id:string; title:string; body:string; link:string; source:string; publishedAt:string; topic:string; media?:{image?:string;imageLabel?:string;video?:string;videoLabel?:string;poster?:string} }
function clean(s:string){
  return (s||"")
    .replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&")
    .replace(/<[^>]+>/g," ")
    .replace(/\b(?:Article|Comments?)\s+URL:\s*\S+/gi," ")
    .replace(/https?:\/\/\S+/gi," ")
    .replace(/\bPoints:\s*\d+\s*#?\s*Comments?:\s*\d+/gi," ")
    .replace(/\s+/g," ").trim();
}
function ago(iso:string){const s=(Date.now()-Date.parse(iso))/1000;if(s<3600)return `${Math.max(1,Math.round(s/60))}m ago`;if(s<86400)return `${Math.round(s/3600)}h ago`;return `${Math.round(s/86400)}d ago`;}

export default function FeedPage(){
  const [prompt,setPrompt]=useState(""); const [schedule,setSchedule]=useState("daily");
  const [cards,setCards]=useState<Card[]>([]); const [topics,setTopics]=useState<string[]>([]);
  const [editing,setEditing]=useState(false); const [draft,setDraft]=useState("");
  const [generating,setGenerating]=useState(true); const [error,setError]=useState("");
  const load=useCallback(async()=>{
    setGenerating(true); setError("");
    try{ const r=await fetch("/api/feed"); const d=await r.json();
      if(!r.ok) throw new Error(d.error||"Sign in first.");
      setPrompt(d.prefs.prompt); setDraft(d.prefs.prompt); setSchedule(d.prefs.schedule);
      setCards(d.cards||[]); setTopics(d.topics||[]);
    }catch(e){ setError(e instanceof Error?e.message:"Could not load your feed."); }
    setGenerating(false);
  },[]);
  useEffect(()=>{void load();},[load]);
  async function saveAndGenerate(){
    setGenerating(true);
    try{ const r=await fetch("/api/feed",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt:draft,schedule})});
      const d=await r.json(); if(!r.ok) throw new Error(d.error||"Could not save.");
      setPrompt(d.prefs.prompt); setCards(d.cards||[]); setTopics(d.topics||[]); setEditing(false); toast.success("Feed updated.");
    }catch(e){ toast.error(e instanceof Error?e.message:"Could not save."); }
    setGenerating(false);
  }
  return (
    <main className="mx-auto box-border flex min-h-dvh w-full min-w-0 max-w-2xl flex-col overflow-x-clip px-3 pb-24 pt-6 sm:px-4 sm:pt-8">
      <style>{`@keyframes feed-zoom{from{transform:scale(1)}to{transform:scale(1.12) translate(-1.5%,1.5%)}}`}</style>
      <h1 className="font-display text-3xl font-bold">Feed</h1>
      <section aria-label="Feed control" className="mt-5 w-full min-w-0 overflow-hidden rounded-md border-2 border-slate-900 bg-slate-950 text-slate-100 shadow-[6px_6px_0_0_rgba(15,23,42,0.85)] dark:border-slate-100 dark:shadow-[6px_6px_0_0_rgba(241,245,249,0.35)]">
        <div className="flex items-center justify-between gap-2 border-b border-slate-700 px-4 py-2.5">
          <p className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-300">
            <Radio className="size-3.5" aria-hidden /> Feed control
          </p>
          <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">{schedule} refresh</span>
        </div>
        <div className="border-l-4 border-emerald-400 px-4 py-4">
          {editing ? (
            <>
              <label htmlFor="feed-prompt" className="font-mono text-[11px] uppercase tracking-widest text-slate-400">Topics &amp; tone</label>
              <textarea id="feed-prompt" value={draft} onChange={e=>setDraft(e.target.value)} rows={4}
                className="mt-2 box-border w-full min-w-0 resize-y rounded-none border border-slate-600 bg-slate-900 p-3 font-mono text-sm leading-relaxed text-slate-50 outline-none focus:border-emerald-400" />
              <label className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-widest text-slate-400">Refresh
                <select value={schedule} onChange={e=>setSchedule(e.target.value)} className="min-h-10 rounded-none border border-slate-600 bg-slate-900 px-2 font-mono text-sm normal-case tracking-normal text-slate-50">
                  <option value="manual">Manual</option><option value="hourly">Hourly</option><option value="daily">Daily</option>
                </select></label>
            </>
          ) : (
            <p className="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed [overflow-wrap:anywhere]">{prompt||"Loading your feed prompt…"}</p>
          )}
          {topics.length? <p className="mt-3 break-words font-mono text-[11px] uppercase tracking-widest text-slate-400 [overflow-wrap:anywhere]">Signal: {topics.join(" / ")}</p>:null}
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={editing?saveAndGenerate:load} disabled={generating}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-none bg-emerald-400 px-4 font-mono text-sm font-bold uppercase tracking-wider text-slate-950 disabled:opacity-70 sm:flex-none sm:px-6">
              <RefreshCw className={`size-4 ${generating?"animate-spin":""}`}/>{generating?"Tuning…":editing?"Save & tune":"Tune feed"}</button>
            <button onClick={()=>{setDraft(prompt);setEditing(v=>!v);}} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-none border border-slate-500 px-4 font-mono text-sm font-bold uppercase tracking-wider text-slate-100 sm:flex-none sm:px-6">
              <Pencil className="size-4"/>{editing?"Cancel":"Edit signal"}</button>
          </div>
        </div>
      </section>
      {error ? <div className="mt-6 w-full min-w-0 rounded-md border border-border p-5 text-sm"><p className="break-words">{error}</p>
        <Link href="/auth/sign-in" className="mt-3 inline-flex min-h-10 items-center rounded-md border border-border px-4 font-semibold">Sign in</Link></div>:null}
      {!generating && !error && cards.length===0 ? <p className="mt-6 text-sm text-muted-foreground">No stories matched yet. Edit your signal with topics you follow, then tune again.</p>:null}
      <div className="mt-2 w-full min-w-0 divide-y divide-border">
        {cards.map(c=>(
          <article key={c.id} className="flex w-full min-w-0 gap-3 py-5 sm:gap-4">
            <div aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-base font-bold text-brand sm:size-11 sm:text-lg">{c.source.charAt(0).toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <h2 className="min-w-0 break-words text-base font-semibold leading-snug [overflow-wrap:anywhere] sm:text-lg">{clean(c.title)}</h2>
                <time className="shrink-0 text-xs text-muted-foreground">{ago(c.publishedAt)}</time>
              </div>
              {c.media?.video?(
                <figure className="mt-3 w-full min-w-0">
                  <video src={c.media.video} poster={c.media.poster||c.media.image} controls muted playsInline preload="metadata"
                    aria-label={clean(c.title)} className="aspect-video h-auto w-full max-w-full rounded-md bg-black object-cover" />
                  <figcaption className="mt-1 break-words text-[11px] text-muted-foreground">{c.media.videoLabel}</figcaption>
                </figure>
              ):c.media?.image?(
                <figure className="mt-3 w-full min-w-0">
                  <div className="relative aspect-video w-full max-w-full overflow-hidden rounded-md bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.media.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover [animation:feed-zoom_14s_ease-in-out_infinite_alternate]" />
                    <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">Animated preview</span>
                  </div>
                  <figcaption className="mt-1 break-words text-[11px] text-muted-foreground">{c.media.imageLabel}</figcaption>
                </figure>
              ):null}
              {clean(c.body)?<p className="mt-1.5 line-clamp-4 break-words text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{clean(c.body)}</p>:null}
              <p className="mt-2 break-words text-sm [overflow-wrap:anywhere]"><span className="text-muted-foreground">{c.source} · {c.topic} · </span>
                <a href={c.link} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">Read source</a></p>
            </div>
          </article>
        ))}
      </div>
      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 border-t border-border bg-card/95 backdrop-blur-xl">
        <div className="mx-auto grid w-full max-w-2xl grid-cols-5 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1.5">
          {[{label:"Chat",icon:MessageSquare,href:"/"},{label:"Feed",icon:Newspaper,href:"/feed",active:true},
            {label:"Connectors",icon:Plug,href:"/connectors"},{label:"Remote",icon:MonitorSmartphone,href:"/remote"},
            {label:"Settings",icon:Settings,href:"/account"}].map(i=>(
            <Link key={i.label} href={i.href} aria-current={i.active?"page":undefined}
              className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 ${i.active?"text-brand":"text-muted-foreground"}`}>
              <i.icon className="size-5"/><span className="truncate text-[10px] font-medium">{i.label}</span></Link>
          ))}
        </div>
      </nav>
    </main>
  );
}
