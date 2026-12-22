// Env-gated Supabase Auth via REST (no new dependency, non-breaking).
export const supabaseConfigured=()=>Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
export function googleLoginUrl(origin:string){const u=process.env.NEXT_PUBLIC_SUPABASE_URL;if(!u)return null;
 return `${u}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(origin+'/account/callback')}`;}
export async function emailMagicLink(email:string,origin:string){const u=process.env.NEXT_PUBLIC_SUPABASE_URL,k=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!u||!k)return{ok:false,error:'Supabase not configured'};
 const r=await fetch(`${u}/auth/v1/otp`,{method:'POST',headers:{apikey:k,'Content-Type':'application/json'},body:JSON.stringify({email,create_user:true,options:{email_redirect_to:origin+'/account/callback'}})});
 return{ok:r.ok,error:r.ok?undefined:'Could not send magic link'};}
export async function saveChatSession(title:string,messages:unknown[]){ // saved sessions, own-user RLS
 try{const raw=localStorage.getItem('sb-session');const s=raw?JSON.parse(raw):null;
  const u=process.env.NEXT_PUBLIC_SUPABASE_URL,k=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!u||!k||!s?.access_token)return{ok:false,local:true};
  const r=await fetch(`${u}/rest/v1/chat_sessions`,{method:'POST',headers:{apikey:k,Authorization:`Bearer ${s.access_token}`,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({title,messages})});
  return{ok:r.ok};}catch{return{ok:false,local:true};}}
