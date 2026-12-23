import { NextResponse } from "next/server";
const IDS=new Set(["bolt","alpha-wolf","estrella","racer","nova","glitch","king","orbit","kenji","marina","foxx","seraph"]);
export async function POST(req:Request){const b=await req.json().catch(()=>({}));const id=String(b?.id||"");if(!IDS.has(id))return NextResponse.json({ok:false,error:"unknown character"},{status:400});const r=NextResponse.json({ok:true,id});r.cookies.set("au_avatar",id,{path:"/",maxAge:31536000,sameSite:"lax"});return r;}
export async function GET(req:Request){const m=(req.headers.get("cookie")||"").match(/au_avatar=([a-z-]+)/);return NextResponse.json({ok:true,id:m&&IDS.has(m[1])?m[1]:null});}
