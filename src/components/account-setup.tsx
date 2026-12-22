'use client';import{useState}from'react';import{googleLoginUrl,emailMagicLink,supabaseConfigured}from'@/lib/supabase-rest';
export default function AccountSetup(){const[email,setEmail]=useState('');const[msg,setMsg]=useState('');
 const configured=supabaseConfigured();
 return <main style={{maxWidth:440,margin:'8vh auto',padding:24,fontFamily:'system-ui'}}>
 <img src='/icon-512.png' alt='' width={64} height={64}/><h1>Set up your account</h1>
 <p>Save login and chat sessions across devices.</p>
 {!configured&&<p role='status'>Account backend not configured yet (Supabase env pending). Chat still works.</p>}
 <button disabled={!configured} onClick={()=>{const u=googleLoginUrl(location.origin);if(u)location.href=u;}}
  style={{width:'100%',padding:14,borderRadius:12,background:'#fff',color:'#111',fontWeight:700}}>Continue with Google / Gmail</button>
 <form onSubmit={async e=>{e.preventDefault();const r=await emailMagicLink(email,location.origin);setMsg(r.ok?'Check your email for the sign-in link.':(r.error||'Failed'));}} style={{marginTop:16,display:'grid',gap:10}}>
 <input type='email' required value={email} onChange={e=>setEmail(e.target.value)} placeholder='you@gmail.com' style={{padding:12,borderRadius:10}}/>
 <button disabled={!configured} style={{padding:12,borderRadius:10}}>Email me a sign-in link</button></form>
 {msg&&<p>{msg}</p>}<p><a href='/'>Back to chat</a></p></main>;}
