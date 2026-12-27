const {handle}=require('../../../lib/notify-server');
async function run(req){let status=200,body='';const res={set statusCode(c){status=c},get statusCode(){return status},setHeader(){},end(b){body=b||''}};
  const r={url:req.url,method:req.method,body:await req.json().catch(()=>({})),on(){}};
  await handle(r,res);return new Response(body,{status,headers:{'Content-Type':'application/json'}});}
export const GET=run; export const POST=run;
