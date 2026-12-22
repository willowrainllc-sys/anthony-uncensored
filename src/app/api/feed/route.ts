import { NextRequest } from "next/server";
import { resolveSession } from "@/lib/session";
import { readFeedPrefs, writeFeedPrefs, generateFeed } from "@/lib/feed";
export const runtime="nodejs"; export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
  const session=await resolveSession(request.headers);
  if(!session) return Response.json({error:"Sign in first."},{status:401});
  const prefs=await readFeedPrefs();
  const feed=await generateFeed(prefs);
  return Response.json({ok:true,prefs,...feed});
}
export async function POST(request:NextRequest){
  const session=await resolveSession(request.headers);
  if(!session) return Response.json({error:"Sign in first."},{status:401});
  const body=await request.json().catch(()=>({}));
  const prefs=await writeFeedPrefs(body);
  const feed=await generateFeed(prefs);
  return Response.json({ok:true,prefs,...feed});
}
