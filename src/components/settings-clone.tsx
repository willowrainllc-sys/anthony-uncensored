"use client";
import { useEffect, useState } from "react";
import { LanguageRow } from "./language-picker";
/*SETTINGS-CLONE-1 Muse sheet layout, honest status*/
const CAT:[string,string,string][]=[["gmail","Gmail","Productivity"],["notion","Notion","Productivity"],["outlook","Outlook Mail","Productivity"],["google-calendar","Google Calendar","Productivity"],["google-drive","Google Drive","Productivity"],["google-docs","Google Docs","Productivity"],["google-sheets","Google Sheets","Productivity"],["instagram","Instagram","Social"],["facebook","Facebook","Social"],["messenger","Messenger","Social"],["threads","Threads","Social"],["canva","Canva","Design"],["figma","Figma","Design"],["github","GitHub","Developer"],["lovable","Lovable","Developer"],["replit","Replit","Developer"],["vercel","Vercel","Developer"],["supabase","Supabase","Developer"],["shopify","Shopify","Commerce"],["stripe","Stripe","Commerce"],["wix","Wix","Commerce"],["square","Square","Commerce"],["plaid","Plaid Finances","Finance"],["philips-hue","Philips Hue","Home"],["gopuff","Gopuff","Delivery"],["lugg","Lugg","Delivery"],["uber-courier","Uber Courier","Delivery"]];
const READY=new Set(["gmail","outlook","google-calendar","google-drive","google-docs","canva","figma","github","lovable","replit","vercel","shopify","stripe","wix","facebook","instagram","threads","messenger"]);
const SET:[string,string,string][]=[["general","⚙","General"],["browser","◎","Browser"],["connectors","🔌","Connectors"],["wallet","👛","Wallet"],["secure","🛡","Secure credentials store"],["permissions","✋","Permissions"],["messaging","💬","Messaging channels"],["devices","📱","Devices"],["data","🗄","Data controls"],["help","?","Help & support"],["legal","✓","Legal info"]];
export function SettingsClone({brand}:{brand:string}){
 const [view,setView]=useState("settings");const [seg,setSeg]=useState("available");const [q,setQ]=useState("");const [toast,setToast]=useState("");
 const [tog,setTog]=useState<Record<string,boolean>>({});
 useEffect(()=>{try{setTog(JSON.parse(localStorage.getItem("settings_toggles")||"{}"))}catch{}},[]);
 function flip(k:string){const n={...tog,[k]:!tog[k]};setTog(n);localStorage.setItem("settings_toggles",JSON.stringify(n));setToast("Saved on this device")}
 function say(t:string){setToast(t);setTimeout(()=>setToast(""),3000)}
 const row=(label:string,sub:string,action:string,fn:()=>void)=>(<div key={label} className="flex items-center gap-4 border-b border-white/10 py-4 last:border-0"><div className="flex-1"><div className="text-[17px]">{label}</div>{sub&&<div className="text-sm text-zinc-400">{sub}</div>}</div><button className="text-[#2f9bff]" onClick={fn}>{action}</button></div>);
 const toggle=(k:string,label:string)=>(<div key={k} className="flex items-center border-b border-white/10 py-4 last:border-0"><div className="flex-1 text-[17px]">{label}</div><button onClick={()=>flip(k)} className={`rounded-full px-4 py-2 font-bold ${tog[k]?"bg-white text-black":"bg-zinc-800"}`}>{tog[k]?"On":"Off"}</button></div>);
 const group=(children:React.ReactNode)=>(<div className="rounded-[22px] bg-[#2b2b2b] px-5 py-1">{children}</div>);
 let body:React.ReactNode=null;
 if(view==="settings")body=<>{SET.map(s=>(<button key={s[0]} onClick={()=>setView(s[0])} className="flex w-full items-center gap-5 border-b border-white/10 py-5 text-left text-xl"><span className="w-8 text-center grayscale brightness-150">{s[1]}</span>{s[2]}<span className="ml-auto text-zinc-500">›</span></button>))}</>;
 else if(view==="connectors"){
  const rows=CAT.filter(c=>!q||(c[1]+c[2]).toLowerCase().includes(q.toLowerCase()));
  const cats=[...new Set(rows.map(c=>c[2]))];
  body=<>
   <label className="mb-3 flex items-center gap-3 rounded-full bg-[#2b2b2b] px-5 py-4">⌕<input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search" className="flex-1 bg-transparent text-[17px] outline-none placeholder:text-zinc-500"/></label>
   <div className="mb-6 flex rounded-full bg-[#2b2b2b] p-1">{["available","connected"].map(s=>(<button key={s} onClick={()=>setSeg(s)} className={`flex-1 rounded-full py-3 capitalize ${seg===s?"bg-[#4a4a4a] font-semibold":""}`}>{s}</button>))}</div>
   {seg==="connected"?<>{group(<>{row("Browser tools","Live hosted Chromium · Take the wheel","View",()=>location.href="/workspace")}{row("Image studio","Free daily images","View",()=>location.href="/")}</>)}<p className="mt-4 text-zinc-400">No fake Connected — account grants show here only after a real OAuth grant.</p></>
   :<><div className="mb-3 font-semibold text-zinc-400">Featured</div>
   <div className="grid grid-cols-3 gap-3">{[["Instagram","Catch up on friends and the creators you love","instagram"],["Google Calendar","Manage calendar events and scheduling","googlecalendar"],["Google Drive","Search and manage your files and documents","googledrive"]].map(f=>(<button key={f[0]} onClick={()=>say(f[0]+": grant flow opens from Connectors")} className="min-h-[230px] rounded-[22px] bg-[#2b2b2b] p-4 text-left"><img src={`https://cdn.simpleicons.org/${f[2]}`} alt="" className="h-14 w-14 rounded-[14px] bg-white object-contain p-1.5"/><b className="mt-4 block text-[19px] leading-tight">{f[0]}</b><p className="mt-1 text-[15px] text-zinc-400">{f[1]}</p></button>))}</div>
   {cats.map(k=>(<div key={k}><div className="mb-3 mt-7 flex justify-between font-semibold text-zinc-400">{k}<span className="font-medium text-white">See all &nbsp;›</span></div>{group(rows.filter(c=>c[2]===k).map(c=>(<div key={c[0]} className="flex items-center gap-4 border-b border-white/10 py-4 last:border-0"><span className="grid h-[52px] w-[52px] place-items-center rounded-[14px] bg-white text-[22px] font-black text-black">{c[1][0]}</span><span className="flex-1 text-[18px]">{c[1]}</span><a className="text-[#2f9bff]" href="/connectors">{READY.has(c[0])?"View":"Connect"}</a></div>)))}</div>))}
   </>}
  </>;
 }
 else if(view==="general")body=group(<><LanguageRow/>{toggle("voice","Voice replies")}{toggle("notif","Notifications")}{row("Plan","Free 10 chats + 5 images/day","Pricing",()=>location.href="/pricing")}</>);
 else if(view==="browser")body=group(<>{row("Live browser","Take the wheel / Hand it back","Open",()=>location.href="/workspace")}{row("Extension pairing","Chrome · Edge · Firefox · Brave","Pair",()=>location.href="/remote")}</>);
 else if(view==="wallet")body=group(<>{row(brand+" Pro","Stripe checkout · no card stored here","Subscribe",()=>location.href="/pricing")}</>);
 else if(view==="secure")body=group(<>{row("No raw secrets here","Passwords/codes never in chat. Secure Vault / official OAuth only.","",()=>{})}{row("Connector grants","","View",()=>setView("connectors"))}</>);
 else if(view==="permissions")body=<>{group(<>{toggle("mic","Microphone")}{toggle("files","File attach")}{toggle("browserapprove","Ask before browser writes")}</>)}<p className="mt-4 text-zinc-400">Approval cards still need your tap — nothing auto-approves.</p></>;
 else if(view==="messaging")body=group(<>{row("Team connections","","Open",()=>location.href="/workspace")}{row("Copy invite","","Copy",()=>{navigator.clipboard?.writeText(location.origin);say("Invite copied")})}{row("Messenger / WhatsApp","Not connected — nothing sent for you","",()=>{})}</>);
 else if(view==="devices")body=group(<>{row("This device",typeof navigator!=="undefined"?navigator.userAgent.slice(0,80):"","",()=>{})}{row("Pair extension / remote","","Pair",()=>location.href="/remote")}</>);
 else if(view==="data")body=group(<>{row("Export on-device data","","Export",()=>{const o:Record<string,string|null>={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i)!;o[k]=localStorage.getItem(k)}const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(o,null,2)],{type:"application/json"}));a.download="settings-data.json";a.click()})}{row("Clear local data","","Clear",()=>{if(confirm("Clear local data on this device?")){localStorage.clear();say("Cleared")}})}</>);
 else if(view==="help")body=group(<>{row("Workspace hub","","Open",()=>location.href="/workspace")}{row("Support email","","Email",()=>location.href="mailto:willow.rain.llc@gmail.com")}</>);
 else if(view==="legal")body=group(<>{row("Privacy","","View",()=>location.href="/privacy")}{row("Terms","","View",()=>location.href="/terms")}</>);
 const title=view==="settings"?"Settings":SET.find(s=>s[0]===view)?.[2]||"Settings";
 return <div className="mx-auto min-h-dvh w-full max-w-[560px] rounded-t-[28px] bg-[#111] px-5 pb-24 pt-3 text-white">
  <div className="mx-auto mb-5 h-[5px] w-[52px] rounded-full bg-zinc-600"/>
  <div className="mb-5 flex items-center gap-4">{view!=="settings"&&<button aria-label="Back" onClick={()=>setView("settings")} className="grid h-[42px] w-[42px] place-items-center rounded-full bg-[#2b2b2b] text-2xl">‹</button>}<h1 className="text-[26px] font-bold">{title}</h1></div>
  {body}
  {toast&&<div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-white px-5 py-3 font-bold text-black">{toast}</div>}
 </div>;
}
