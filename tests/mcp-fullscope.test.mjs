// MCP-FULLSCOPE-1 handler tests (run: bun tests/mcp-fullscope.test.mjs)
import assert from "node:assert";
import { handleMcp, docsInfo } from "../src/lib/public-mcp.ts";
const call=(name,args,ctx={host:"anthonyuncensored.com",ip:"1.2.3.4"})=>handleMcp({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}},ctx);
const init=await handleMcp({jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-03-26"}},{host:"freechatuncensored.com"});
assert.equal(init.status,200); assert.match(init.payload.result.instructions,/approval-gated/);
const list=await handleMcp({jsonrpc:"2.0",id:2,method:"tools/list"},{host:"anthonyuncensored.com"});
const tools=list.payload.result.tools; assert.equal(tools.length,15,tools.map(t=>t.name).join(","));
const writes=tools.filter(t=>t.name.startsWith("propose_"));
assert.equal(writes.length,7); assert.ok(writes.every(t=>t.annotations.readOnlyHint===false&&t.annotations.destructiveHint===false));
assert.ok(tools.filter(t=>!t.name.startsWith("propose_")).every(t=>t.annotations.readOnlyHint===true));
// unauthenticated gated write: approval-required, executed:false, nothing stored
for(const [n,a] of [["propose_task",{title:"T",confirm:true}],["propose_message",{title:"M",body:"hi",confirm:true}],["propose_share",{title:"S",resourceRef:"https://example.com/x",confirm:true}],["propose_browser_action",{title:"B",action:"open",confirm:true}],["propose_code_change",{title:"C",instructions:"edit",confirm:true}],["propose_deploy",{title:"D",project:"app",confirm:true}],["propose_connector_action",{title:"G",connector:"gmail",operation:"send_email",confirm:true}]]){
  const r=await call(n,a); const sc=r.payload.result.structuredContent;
  assert.equal(sc.status,"approval-required",n); assert.equal(sc.executed,false); assert.equal(sc.proposal,null);
}
// body gate: confirm missing/false
let r=await call("propose_task",{title:"T",confirm:false}); assert.equal(r.payload.result.structuredContent.status,"approval-required");
// secret field rejected
r=await call("propose_task",{title:"T",confirm:true,api_key:"x"}); assert.ok(r.payload.error||r.payload.result.isError);
// signed-in: pending proposal, executed:false; approval_status lists it; unauth status gated
const owner={host:"anthonyuncensored.com",ip:"5.6.7.8",ownerKey:"owner-test-1"};
r=await call("propose_deploy",{title:"Ship it",project:"anthony-uncensored",environment:"production",confirm:true},owner);
let sc=r.payload.result.structuredContent; assert.equal(sc.status,"pending"); assert.equal(sc.executed,false); assert.equal(sc.proposal.status,"pending");
r=await call("approval_status",{},owner); assert.equal(r.payload.result.structuredContent.proposals.length,1);
r=await call("approval_status",{}); assert.equal(r.payload.result.structuredContent.status,"approval-required");
// read tools preserved
r=await call("date_calculate",{operation:"add_days",start:"2026-12-23",days:30}); assert.match(JSON.stringify(r.payload),/2027-01-22/);
r=await call("app_info",{}); assert.match(JSON.stringify(r.payload),/approval-gated/);
const d=docsInfo({host:"freechatuncensored.com"}); assert.equal(d.tools.length,15); assert.match(d.authentication,/signed-in owner/);
console.log("mcp-fullscope: all pass, tools=15 (7 read + 7 write-proposal + approval_status)");
