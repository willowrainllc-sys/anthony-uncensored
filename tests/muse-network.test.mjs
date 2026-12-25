/**
 * MUSE-NETWORK-1 harness (no network, no secrets).
 * Run: bun tests/muse-network.test.mjs
 * Covers: honest REVIEW PENDING status, per-app labels, secret-field
 * rejection, pending -> approve/deny gate (never executed/shared),
 * owner isolation, final decisions, and card/dashboard/MCP wiring.
 */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  museAppLabelForHost,
  museNetworkStatus,
  validateMuseProposal,
} from "../src/lib/muse-network-protocol.ts";
import {
  createMuseProposal,
  decideMuseProposal,
  listMuseProposals,
} from "../src/lib/muse-network-store.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log(`ok - ${name}`); };

check("status honest: review pending, not approved/connected, MCP linked", () => {
  const s = museNetworkStatus("anthonyuncensored.com");
  assert.equal(s.status, "review-pending");
  assert.equal(s.statusLabel, "REVIEW PENDING");
  assert.equal(s.submitted, "2026-12-24");
  assert.equal(s.approved, false);
  assert.equal(s.connected, false);
  assert.equal(s.mcpEndpoint, "https://anthonyuncensored.com/api/connector/mcp");
  assert.equal(s.bridge.tasks, "/api/muse-network/tasks");
  assert.equal(s.bridge.share, "/api/muse-network/share");
});

check("per-app label follows host (both apps, one repo)", () => {
  assert.equal(museAppLabelForHost("freechatuncensored.com").appName, "FreeChat Uncensored");
  assert.equal(museAppLabelForHost("www.freechatuncensored.com").appId, "freechat-uncensored");
  assert.equal(museAppLabelForHost("anthonyuncensored.com").appName, "Anthony Uncensored");
  assert.equal(museNetworkStatus("freechatuncensored.com").mcpEndpoint,
    "https://freechatuncensored.com/api/connector/mcp");
});

check("secret-looking fields rejected, allowlist enforced", () => {
  assert.ok("error" in validateMuseProposal("task", { title: "x", apiKey: "no" }));
  assert.ok("error" in validateMuseProposal("share", { title: "x", nested: { token: "no" } }));
  assert.ok("error" in validateMuseProposal("share",
    { title: "x", resourceRef: "https://e.example/f?token=abc" }));
  assert.ok("error" in validateMuseProposal("task", { summary: "no title" }));
  const ok = validateMuseProposal("task", { title: "  Do it  ", extra: "dropped" });
  assert.equal(ok.input.title, "Do it");
  assert.equal(ok.input.resourceRef, null);
});

check("pending -> approve records only: executed/shared stay false", () => {
  const p = createMuseProposal("owner-a", "anthonyuncensored.com", "task",
    { title: "T1", summary: null, resourceType: null, resourceRef: null });
  assert.equal(p.status, "pending");
  assert.equal(p.executed, false);
  const decided = decideMuseProposal("owner-a", "task", p.id, "approve");
  assert.equal(decided.proposal.status, "approved");
  assert.equal(decided.proposal.executed, false);
  assert.equal(decided.proposal.shared, false);
  // Decision is final.
  assert.equal(decideMuseProposal("owner-a", "task", p.id, "deny").status, 409);
});

check("deny + owner isolation + kind isolation", () => {
  const p = createMuseProposal("owner-a", "freechatuncensored.com", "share",
    { title: "S1", summary: null, resourceType: "doc", resourceRef: "doc-1" });
  assert.equal(p.appId, "freechat-uncensored");
  assert.equal(decideMuseProposal("owner-b", "share", p.id, "approve").status, 404);
  assert.equal(decideMuseProposal("owner-a", "task", p.id, "approve").status, 404);
  const denied = decideMuseProposal("owner-a", "share", p.id, "deny");
  assert.equal(denied.proposal.status, "denied");
  assert.equal(denied.proposal.shared, false);
  assert.ok(listMuseProposals("owner-b", "share").length === 0);
});

check("card + dashboard + routes wiring, MCP preserved", () => {
  const card = read("src/components/muse-network-card.tsx");
  assert.ok(card.includes("REVIEW PENDING") || card.includes("MUSE_NETWORK_STATUS_LABEL"));
  assert.ok(card.includes("agent.meta.ai"), "Muse logo");
  assert.ok(card.includes("MUSE_NETWORK_MCP_PATH"), "card links existing MCP endpoint");
  assert.ok(card.includes("not") && card.includes("approved"), "honest not-approved copy");
  const dash = read("src/components/connectors-dashboard.tsx");
  assert.ok(dash.includes("<MuseNetworkCard />"));
  for (const route of ["status", "tasks", "share"]) {
    assert.ok(read(`src/app/api/muse-network/${route}/route.ts`).includes("force-dynamic"));
  }
  const handler = read("src/lib/muse-network-route.ts");
  assert.ok(handler.includes("resolveSession") && handler.includes("status: 401"));
  const mcp = read("src/app/api/connector/mcp/route.ts");
  assert.ok(mcp.includes("handleMcp"), "existing MCP endpoint untouched");
});

console.log(`\n${passed} checks passed`);
