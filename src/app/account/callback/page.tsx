'use client';import{useEffect,useState}from'react';
export default function Callback(){const[m,setM]=useState('Finishing sign-in\u2026');
 useEffect(()=>{const h=new URLSearchParams(location.hash.slice(1));const t=h.get('access_token');
  if(t){localStorage.setItem('sb-session',JSON.stringify({access_token:t,refresh_token:h.get('refresh_token'),expires_at:h.get('expires_at')}));setM('Signed in. Sessions will be saved.');}
  else setM('No session returned. Try again from account setup.');},[]);
 return <main style={{maxWidth:440,margin:'8vh auto',padding:24,fontFamily:'system-ui'}}><h1>Account</h1><p>{m}</p><a href='/'>Back to chat</a></main>;}
