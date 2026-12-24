/**
 * CONNECTORS-WIRED-1 local harness (no network, no secrets).
 * Run: node tests/connectors-wired.test.mjs
 * Source-level assertions for the connector agent layer: priority
 * catalog coverage, new read tools, write-approval gate order,
 * needs-setup OAuth bounce, setup endpoint auth + marker, and that
 * setup output carries env NAMES only.
 */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
};

const catalogSrc = read("src/lib/connectors-catalog.ts");
const catalog = JSON.parse(catalogSrc.match(/= (\[.*?\]);\n/s)[1]);
const catalogIds = new Set(catalog.map((c) => c.id));
const toolsSrc = read("src/lib/connector-tools.ts");
const oauthSrc = read("src/lib/connectors-oauth.ts");
const setupSrc = read("src/lib/connectors-setup.ts");
const callbackSrc = read("src/app/api/connectors/oauth/[id]/callback/route.ts");
const startSrc = read("src/app/api/connectors/oauth/[id]/start/route.ts");
const setupRouteSrc = read("src/app/api/connectors/setup/route.ts");
const connectorsRouteSrc = read("src/app/api/connectors/route.ts");
const paritySrc = read("src/app/api/parity/route.ts");
const dashboardSrc = read("src/components/connectors-dashboard.tsx");

const PRIORITY = [
  "gmail", "google-calendar", "google-drive", "google-docs", "google-sheets",
  "outlook", "outlook-calendar", "instagram", "facebook", "messenger",
  "threads", "canva", "figma", "github", "lovable", "replit", "vercel",
  "shopify", "stripe", "wix", "square", "supabase", "plaid", "philips-hue",
];

check("catalog priority coverage (incl. plaid, hue)", () => {
  for (const id of PRIORITY) assert.ok(catalogIds.has(id), `missing ${id}`);
  assert.ok(catalog.length >= 101, `catalog shrank: ${catalog.length}`);
  for (const c of catalog) {
    assert.ok(c.name && c.category, `entry ${c.id} missing name/category`);
  }
});

const NEW_TOOLS = [
  "google-docs.search", "google-docs.get", "google-sheets.get",
  "google-sheets.search", "outlook.list_messages",
  "outlook-calendar.list_events", "instagram.me", "instagram.media",
  "facebook.me", "facebook.pages", "messenger.pages",
  "messenger.conversations", "threads.me", "threads.posts",
  "canva.designs", "figma.me", "figma.file", "shopify.products",
  "shopify.orders", "wix.sites", "plaid.balances", "atlassian.resources",
];

check("new priority read tools registered with connectorId", () => {
  for (const id of NEW_TOOLS) {
    assert.ok(toolsSrc.includes(`id: "${id}"`), `missing tool ${id}`);
  }
  const toolCount = (toolsSrc.match(/connectorId: "/g) ?? []).length;
  assert.ok(toolCount >= 43, `expected >=43 tools, got ${toolCount}`);
  // New tools are reads: none of them is flagged write.
  for (const id of NEW_TOOLS) {
    const at = toolsSrc.indexOf(`id: "${id}"`);
    const block = toolsSrc.slice(at, at + 600);
    assert.ok(!block.includes("write: true"), `${id} must be read-only`);
  }
});

check("unconnected tools fail honest (no fake data path)", () => {
  assert.ok(toolsSrc.includes("is not connected (or its grant expired"));
  assert.ok(toolsSrc.includes("Connect ${tool.connectorId} first"));
  assert.ok(toolsSrc.includes("Plaid is needs-setup: seat PLAID_CLIENT_ID"));
  assert.ok(toolsSrc.includes("Shopify grant has no shop host"));
  assert.ok(toolsSrc.includes("Wix needs accountId:apiKey"));
});

check("write tools require approval before credential use", () => {
  const approvalAt = toolsSrc.indexOf("if (tool.write && !opts.approved)");
  const credentialAt = toolsSrc.indexOf("getConnectorCredential(tool.connectorId");
  assert.ok(approvalAt > -1 && credentialAt > approvalAt);
  assert.ok(toolsSrc.includes("needsApproval: true"));
});

check("oauth start needs-setup bounce", () => {
  assert.ok(startSrc.includes("if (!provider || !creds)"));
  assert.ok(startSrc.includes("-setup`"));
  // Shopify + Slack comma scopes, shop validation.
  assert.ok(startSrc.includes('id === "shopify" || id === "slack" ? ","'));
});

check("known provider fixes present", () => {
  assert.ok(callbackSrc.includes("verifyShopifyHmac"), "shopify HMAC");
  assert.ok(callbackSrc.includes("fb_exchange_token"), "meta long-lived");
  assert.ok(callbackSrc.includes("ig_exchange_token"), "instagram long-lived");
  assert.ok(callbackSrc.includes("th_exchange_token"), "threads long-lived");
  assert.ok(callbackSrc.includes("accessible-resources"), "atlassian cloudId");
  assert.ok(callbackSrc.includes("meta.cloudId"), "atlassian cloudId stored");
  assert.ok(callbackSrc.includes("meta.shop = shop"), "shopify shop stored");
  assert.ok(toolsSrc.includes('kind === "oauth" ? "bearer" : "raw"'), "linear PAT raw");
  assert.ok(oauthSrc.includes('"pages_show_list"'), "facebook pages scope");
  assert.ok(oauthSrc.includes('"pages_read_engagement"'), "messenger scope");
});

check("setup endpoint auth + marker + both domains, names only", () => {
  assert.ok(setupRouteSrc.includes("resolveSession"));
  assert.ok(setupRouteSrc.includes("status: 401"));
  assert.ok(setupSrc.includes('CONNECTORS_WIRED_MARKER = "CONNECTORS-WIRED-1"'));
  assert.ok(setupSrc.includes("https://anthonyuncensored.com"));
  assert.ok(setupSrc.includes("https://freechatuncensored.com"));
  assert.ok(setupSrc.includes("missingEnv"));
  assert.ok(!setupSrc.includes("process.env[name] ??"), "no env value leak shape");
  assert.ok(paritySrc.includes('marker: "CONNECTORS-WIRED-1"'));
  assert.ok(connectorsRouteSrc.includes("marker: CONNECTORS_WIRED_MARKER"));
});

check("blocked connectors exact, no fake paste path", () => {
  for (const id of ["lovable", "replit", "philips-hue"]) {
    assert.ok(setupSrc.includes(`${id === "philips-hue" ? '"philips-hue"' : id}:`), id);
  }
  assert.ok(setupSrc.includes("no documented public personal-token"));
  assert.ok(setupSrc.includes("Hue Remote API"));
  assert.ok(connectorsRouteSrc.includes("BLOCKED_CONNECTORS[def.id]"));
  assert.ok(dashboardSrc.includes('connectMethod === "blocked"'));
});

check("dashboard shop input + setup checklist", () => {
  assert.ok(dashboardSrc.includes('id="shopify-shop"'));
  assert.ok(dashboardSrc.includes("?shop=${encodeURIComponent(shop.trim())}"));
  assert.ok(dashboardSrc.includes("Setup checklist"));
  assert.ok(dashboardSrc.includes("Missing env:"));
});

console.log(`\n${passed} checks passed`);
