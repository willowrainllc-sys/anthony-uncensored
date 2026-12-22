'use client';import{useEffect}from'react';
// Env-gated production AdSense (web). AdMob is mobile SDK only. Renders nothing without IDs.
export default function WebAd(){const client=process.env.NEXT_PUBLIC_ADSENSE_CLIENT,slot=process.env.NEXT_PUBLIC_ADSENSE_SLOT_BANNER;
 useEffect(()=>{if(!client||!slot)return;const s=document.createElement('script');s.async=true;
  s.src=`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;s.crossOrigin='anonymous';document.head.appendChild(s);
  try{(window as any).adsbygoogle=(window as any).adsbygoogle||[];(window as any).adsbygoogle.push({});}catch{}},[client,slot]);
 if(!client||!slot)return null;
 return <ins className='adsbygoogle' style={{display:'block'}} data-ad-client={client} data-ad-slot={slot} data-ad-format='auto' data-full-width-responsive='true'/>;}
