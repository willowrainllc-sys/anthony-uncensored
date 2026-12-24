import { SITE } from "@/lib/branding";
export type SeoSection={h:string;p:string};
export default function SeoPage({title,intro,sections}:{title:string;intro:string;sections:SeoSection[]}){
  const free=SITE.isFreechat;
  return (<main style={{maxWidth:820,margin:"0 auto",padding:"48px 24px",lineHeight:1.7}}>
    <p><a href="/">← {SITE.name}</a></p>
    <h1>{title}</h1><p>{intro}</p>
    {sections.map(s=>(<section key={s.h}><h2>{s.h}</h2><p>{s.p}</p></section>))}
    <h2>{free?"Free to start, Pro when your team grows":"Free to start, Pro when you need more"}</h2>
    <p>Every account starts free with 10 chats and 5 images per day — no trial and no card required to start. {SITE.name} Pro is $15/month for unlimited use, cancel anytime. See <a href="/pricing">pricing</a>, <a href="/features">features</a> and <a href="/help">help</a>.</p>
    <p><a href="/guides">Guides</a> · <a href="/use-cases">Use cases</a> · <a href="/faq">FAQ</a> · <a href="/about">About</a> · <a href="/tutorial">Tutorial</a> · <a href="/contact">Contact</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
  </main>);
}
export function seoMeta(path:string,anthony:[string,string],freechat:[string,string]){
  // SITE is resolved per-deployment from env, so each domain gets its own copy/canonical.
  const [title,description]=SITE.isFreechat?freechat:anthony;
  return {title,description,alternates:{canonical:path},robots:{index:true,follow:true},
    openGraph:{title:`${title} · ${SITE.name}`,description,url:path,type:"website" as const}};
}
