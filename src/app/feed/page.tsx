"use client";
import { BrandLockup } from "@/components/brand";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Newspaper, Pencil, RefreshCw, MessageSquare, Plug, MonitorSmartphone, Settings } from "lucide-react";
import { toast } from "sonner";

interface Card { id:string; title:string; body:string; link:string; source:string; publishedAt:string; topic:string; media?:{image?:string;imageLabel?:string;video?:string;videoLabel?:string;poster?:string} }
function stripHtml(s:string){return (s||"").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();}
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
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4 pb-24 pt-8">
      <style>{`@keyframes feed-zoom{from{transform:scale(1)}to{transform:scale(1.12) translate(-1.5%,1.5%)}}`}</style>
      <BrandLockup compact className="mb-4 text-sm" />
      <h1 className="font-display text-3xl font-bold">Feed</h1>
      <section className="mt-5 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Your feed prompt</p>
        {editing ? (
          <>
            <textarea value={draft} onChange={e=>setDraft(e.target.value)} rows={4} aria-label="Feed prompt"
              className="mt-3 w-full rounded-xl border border-border bg-background p-3 text-base" />
            <label className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">Refresh
              <select value={schedule} onChange={e=>setSchedule(e.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-2 text-foreground">
                <option value="manual">Manual</option><option value="hourly">Hourly</option><option value="daily">Daily</option>
              </select></label>
          </>
        ) : <p className="mt-3 text-lg leading-relaxed">{prompt||"Loading your feed prompt…"}</p>}
        {topics.length? <p className="mt-3 text-xs text-muted-foreground">Tailored to: {topics.join(" · ")}</p>:null}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={()=>{setDraft(prompt);setEditing(v=>!v);}} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-5 font-semibold">
            <Pencil className="size-4"/>{editing?"Cancel":"Edit"}</button>
          <button onClick={editing?saveAndGenerate:load} disabled={generating}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-5 font-semibold text-white disabled:opacity-70">
            <RefreshCw className={`size-4 ${generating?"animate-spin":""}`}/>{generating?"Generating…":editing?"Save & generate":"Generate"}</button>
        </div>
      </section>

      {error ? <div className="mt-6 rounded-2xl border border-border p-5 text-sm"><p>{error}</p>
        <Link href="/auth/sign-in" className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-border px-4 font-semibold">Sign in</Link></div>:null}
      {!generating && !error && cards.length===0 ? <p className="mt-6 text-sm text-muted-foreground">No stories matched yet. Edit your prompt with topics you follow, then generate again.</p>:null}

      <div className="mt-2 divide-y divide-border">
        {cards.map(c=>(
          <article key={c.id} className="flex gap-4 py-5">
            <div aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-lg font-bold text-brand">{c.source.charAt(0).toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-semibold leading-snug">{stripHtml(c.title)}</h2>
                <time className="shrink-0 text-xs text-muted-foreground">{ago(c.publishedAt)}</time>
              </div>
              {c.media?.video?(
                <figure className="mt-3">
                  <video src={c.media.video} poster={c.media.poster||c.media.image} controls muted playsInline preload="metadata"
                    aria-label={stripHtml(c.title)} className="aspect-video w-full rounded-2xl bg-black object-cover" />
                  <figcaption className="mt-1 text-[11px] text-muted-foreground">{c.media.videoLabel}</figcaption>
                </figure>
              ):c.media?.image?(
                <figure className="mt-3 overflow-hidden rounded-2xl">
                  <div className="relative aspect-video w-full overflow-hidden bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.media.image} alt="" loading="lazy" className="h-full w-full object-cover [animation:feed-zoom_14s_ease-in-out_infinite_alternate]" />
                    <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">Animated preview</span>
                  </div>
                  <figcaption className="mt-1 text-[11px] text-muted-foreground">{c.media.imageLabel}</figcaption>
                </figure>
              ):null}
              {c.body?<p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{stripHtml(c.body)}</p>:null}
              <p className="mt-2 text-sm"><span className="text-muted-foreground">{c.source} · {c.topic} · </span>
                <a href={c.link} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">Read source</a></p>
            </div>
          </article>
        ))}
      </div>

      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 border-t border-border bg-card/95 backdrop-blur-xl">
        <div className="mx-auto grid max-w-2xl grid-cols-5 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1.5">
          {[{label:"Chat",icon:MessageSquare,href:"/"},{label:"Feed",icon:Newspaper,href:"/feed",active:true},
            {label:"Connectors",icon:Plug,href:"/connectors"},{label:"Remote",icon:MonitorSmartphone,href:"/remote"},
            {label:"Settings",icon:Settings,href:"/account"}].map(i=>(
            <Link key={i.label} href={i.href} aria-current={i.active?"page":undefined}
              className={`flex min-h-12 flex-col items-center justify-center gap-1 ${i.active?"text-brand":"text-muted-foreground"}`}>
              <i.icon className="size-5"/><span className="text-[10px] font-medium">{i.label}</span></Link>
          ))}
        </div>
      </nav>
    </main>
  );
}
