import "server-only";
import { cookies } from "next/headers";
import { readSettings } from "./user-settings";

export interface FeedMedia { image?:string; imageLabel?:string; video?:string; videoLabel?:string; poster?:string }
export interface FeedCard { id:string; title:string; body:string; link:string; source:string; publishedAt:string; topic:string; media?:FeedMedia }
export interface FeedPrefs { prompt:string; schedule:string; updatedAt?:string }
export const DEFAULT_FEED_PROMPT = "Make me a feed about my interests. Keep the tone clear and direct. Ensure it is quick to skim. Try to avoid clickbait.";
const COOKIE = "au-feed";

export async function readFeedPrefs(): Promise<FeedPrefs> {
  try {
    const raw = (await cookies()).get(COOKIE)?.value;
    if (!raw) return { prompt: DEFAULT_FEED_PROMPT, schedule: "daily" };
    const p = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    return { prompt: String(p.prompt || DEFAULT_FEED_PROMPT).slice(0,1000), schedule: ["manual","hourly","daily"].includes(p.schedule)?p.schedule:"daily", updatedAt:p.updatedAt };
  } catch { return { prompt: DEFAULT_FEED_PROMPT, schedule: "daily" }; }
}
export async function writeFeedPrefs(input: Partial<FeedPrefs>): Promise<FeedPrefs> {
  const prefs: FeedPrefs = { prompt: String(input.prompt || DEFAULT_FEED_PROMPT).slice(0,1000), schedule: ["manual","hourly","daily"].includes(String(input.schedule))?String(input.schedule):"daily", updatedAt:new Date().toISOString() };
  (await cookies()).set(COOKIE, Buffer.from(JSON.stringify(prefs)).toString("base64url"), { httpOnly:true, secure:true, sameSite:"lax", path:"/", maxAge:60*60*24*365 });
  return prefs;
}

const STOP = new Set("make feed about interests keep tone clear direct ensure quick skim avoid clickbait show give want like love interested following news updates please with from that this and the for try also just really very more most into your yours mine".split(" "));
function topics(prompt:string, custom:string): string[] {
  const words = `${prompt} ${custom}`.toLowerCase().replace(/[^a-z0-9\s-]/g," ").split(/\s+/).filter(w=>w.length>2 && !STOP.has(w));
  const freq = new Map<string,number>(); words.forEach(w=>freq.set(w,(freq.get(w)||0)+1));
  const top=[...freq.entries()].sort((a,b)=>b[1]-a[1]).map(([w])=>w).slice(0,4);
  return top.length?top:["technology","ai","business"];
}
function decode(s:string){
  let text=s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1");
  // Decode entities BEFORE stripping tags, repeatedly: feed bodies often
  // arrive as &lt;div&gt;... or double-encoded, and decoding after the
  // strip would resurrect raw HTML into the card text.
  for(let i=0;i<3;i++){
    const next=text.replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">")
      .replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g," ")
      .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)));
    if(next===text) break; text=next;
  }
  return text.replace(/<script[\s\S]*?<\/script>/gi," ")
    .replace(/<style[\s\S]*?<\/style>/gi," ")
    .replace(/<[^>]+>/g," ")
    .replace(/\s+/g," ").trim();
}
function tag(block:string,name:string){const m=block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`,"i"));return m?decode(m[1]):"";}
async function fetchRss(url:string, topic:string): Promise<FeedCard[]> {
  try {
    const res = await fetch(url,{headers:{"user-agent":"Mozilla/5.0 FeedReader"},signal:AbortSignal.timeout(8000),next:{revalidate:900}});
    if(!res.ok) return [];
    const xml = await res.text();
    const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
    return items.slice(0,8).map((b,i)=>{
      const title=tag(b,"title"); const link=tag(b,"link") || (b.match(/<link[^>]+href="([^"]+)"/i)?.[1]||"");
      const body=(tag(b,"description")||tag(b,"summary")||tag(b,"content"))
        .replace(/\b(?:Article|Comments?)\s+URL:\s*\S+/gi," ")
        .replace(/https?:\/\/\S+/gi," ")
        .replace(/\bPoints:\s*\d+\s*#?\s*Comments?:\s*\d+/gi," ")
        .replace(/\s+/g," ").trim().slice(0,280);
      const source=tag(b,"source")||(()=>{try{return new URL(link).hostname.replace(/^www\./,"")}catch{return "Source"}})();
      const date=tag(b,"pubDate")||tag(b,"published")||tag(b,"updated");
      const publishedAt = date && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString() : new Date().toISOString();
      const media:FeedMedia={};
      const thumb=b.match(/<media:(?:thumbnail|content)[^>]+url="([^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i)?.[1]
        || b.match(/<enclosure[^>]+url="([^"]+)"[^>]+type="image\//i)?.[1]
        || b.match(/<itunes:image[^>]+href="([^"]+)"/i)?.[1]
        || b.match(/<img[^>]+src="([^"]+)"/i)?.[1];
      if(thumb){media.image=thumb.replace(/&amp;/g,"&");media.imageLabel=`Source image · ${source}`;}
      const vid=b.match(/<media:content[^>]+url="([^"]+\.(?:mp4|webm)[^"]*)"/i)?.[1]
        || b.match(/<enclosure[^>]+url="([^"]+)"[^>]+type="video\//i)?.[1];
      if(vid){media.video=vid.replace(/&amp;/g,"&");media.videoLabel=`Source video · ${source}`;media.poster=media.image;}
      return { id:`${topic}-${i}-${link}`, title, body, link, source, publishedAt, topic, media };
    }).filter(c=>c.title && c.link.startsWith("http"));
  } catch { return []; }
}

async function commonsMedia(topic:string,kind:"bitmap"|"video"):Promise<{url:string;poster?:string}[]>{
  try{
    const u=new URL("https://commons.wikimedia.org/w/api.php");
    u.search=new URLSearchParams({action:"query",generator:"search",gsrsearch:`${topic} filetype:${kind}`,
      gsrnamespace:"6",gsrlimit:"6",prop:"imageinfo",iiprop:"url|mime",iiurlwidth:"800",format:"json"}).toString();
    const r=await fetch(u,{headers:{"user-agent":"AnthonyFeed/1.0 (willow.rain.llc@gmail.com)"},
      signal:AbortSignal.timeout(8000),next:{revalidate:86400}});
    if(!r.ok)return[];
    const d:any=await r.json();const pages=Object.values(d?.query?.pages||{}) as any[];
    return pages.sort((a,b)=>(a.index||0)-(b.index||0)).flatMap(pg=>{
      const ii=pg.imageinfo?.[0];if(!ii)return[];
      if(kind==="video")return /video\/(webm|mp4)/.test(ii.mime||"")?[{url:ii.url,poster:ii.thumburl}]:[];
      return /image\/(jpeg|png|webp)/.test(ii.mime||"")&&ii.thumburl?[{url:ii.thumburl}]:[];
    });
  }catch{return[];}
}

async function wikiImages(topic:string):Promise<{url:string}[]>{
  try{
    const u=new URL("https://en.wikipedia.org/w/api.php");
    u.search=new URLSearchParams({action:"query",generator:"search",gsrsearch:topic,gsrlimit:"8",
      prop:"pageimages",piprop:"thumbnail",pithumbsize:"800",format:"json"}).toString();
    const r=await fetch(u,{headers:{"user-agent":"AnthonyFeed/1.0 (willow.rain.llc@gmail.com)"},
      signal:AbortSignal.timeout(8000),next:{revalidate:86400}});
    if(!r.ok)return[];
    const d:any=await r.json();
    return (Object.values(d?.query?.pages||{}) as any[])
      .sort((a,b)=>(a.index||0)-(b.index||0))
      .flatMap(pg=>pg.thumbnail?.source?[{url:pg.thumbnail.source}]:[]);
  }catch{return[];}
}
function hash(s:string){let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))>>>0;return h;}
function headlineQuery(title:string,topic:string){
  const words=title.toLowerCase().replace(/[^a-z0-9\s-]/g," ").split(/\s+/)
    .filter(w=>w.length>3&&!STOP.has(w));
  return [...new Set(words)].slice(0,3).join(" ")||topic;
}
async function enrichMedia(cards:FeedCard[]):Promise<FeedCard[]>{
  // Match media to each headline, not just the broad topic, so a
  // crypto-notes story does not get a turbine photo.
  const queries=[...new Set(cards.map(c=>headlineQuery(c.title,c.topic)))].slice(0,12);
  const topics=queries;
  const pool=new Map<string,{images:{url:string}[];videos:{url:string;poster?:string}[]}>();
  await Promise.all(topics.map(async t=>{
    const [commonsImgs,videos]=await Promise.all([commonsMedia(t,"bitmap"),commonsMedia(t,"video")]);
    const images=commonsImgs.length?commonsImgs:await wikiImages(t);
    pool.set(t,{images,videos});
  }));
  const used=new Map<string,number>();
  return cards.map(c=>{
    const media:FeedMedia={...(c.media||{})};
    const q=headlineQuery(c.title,c.topic);const p=pool.get(q)||pool.get(c.topic);const n=used.get(q)||0;used.set(q,n+1);
    if(!media.image&&p?.images.length){
      media.image=p.images[n%p.images.length].url;
      media.imageLabel="Matching image · Wikimedia";
    }
    if(!media.image){
      media.image=`https://image.pollinations.ai/prompt/${encodeURIComponent(c.title+" editorial photo, no text")}?width=800&height=450&nologo=true&seed=${hash(c.id)%100000}`;
      media.imageLabel="Generated image · Sana";
    }
    if(!media.video&&p?.videos.length&&n%3===0){
      const v=p.videos[Math.floor(n/3)%p.videos.length];
      media.video=v.url;media.poster=v.poster||media.image;
      media.videoLabel="Matching video · Wikimedia Commons";
    }
    return {...c,media};
  });
}

export async function generateFeed(prefs:FeedPrefs): Promise<{cards:FeedCard[];topics:string[];generatedAt:string}> {
  const settings = await readSettings();
  const ts = topics(prefs.prompt, settings.customInstructions);
  const queries = [...ts];
  if (settings.shareLocation && settings.latitude && settings.longitude) queries.push(`local news near ${settings.latitude.toFixed(2)},${settings.longitude.toFixed(2)}`);
  const jobs: Promise<FeedCard[]>[] = [];
  for (const q of queries.slice(0,4)) {
    jobs.push(fetchRss(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`, q));
  }
  jobs.push(fetchRss("https://hnrss.org/frontpage", "technology"));
  jobs.push(fetchRss("https://feeds.bbci.co.uk/news/technology/rss.xml", "technology"));
  const all = (await Promise.all(jobs)).flat();
  const seen=new Set<string>(); const cards:FeedCard[]=[];
  for (const c of all.sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt))) {
    const key=c.title.toLowerCase().slice(0,80); if(seen.has(key)) continue; seen.add(key); cards.push(c);
    if(cards.length>=20) break;
  }
  return { cards:await enrichMedia(cards), topics:ts, generatedAt:new Date().toISOString() };
}
