import {MODEL_PRESETS} from '@/lib/model-presets';
export const dynamic='force-dynamic';
// Additive fallback: never blocks UI on backend. Probes LLM with short timeout.
export async function GET(){
 const baseUrl=process.env.LLM_BASE_URL; let live=false;
 if(baseUrl){try{const c=new AbortController();const t=setTimeout(()=>c.abort(),2500);
  const r=await fetch(`${baseUrl.replace(/\/$/,'')}/models`,{signal:c.signal,cache:'no-store'});clearTimeout(t);live=r.ok;}catch{live=false;}}
 const models=MODEL_PRESETS.map(m=>({...m,status:live&&m.provider==='ollama'?'ready':m.status}));
 return Response.json({ok:true,fallback:!live,backend:live?'ready':'offline',models});
}
