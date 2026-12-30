import "server-only";

/**
 * House connector registry overlay — wiring branch feat/connector-wiring
 * (created from `master`, the live branch).
 *
 * This module sits BESIDE the existing connector system in this repo
 * (connectors-catalog.ts, connectors-oauth.ts, connectors-vault.ts,
 * connectors-setup.ts, connector-tools.ts). It does not replace any of it.
 * It adds: (1) the house lanes missing from CONNECTOR_CATALOG, and
 * (2) house-side state corrections where the catalog's `wired` flag and the
 * house proof record disagree — the house record governs, per the MATRIX
 * honesty rule (~/workspace/launch-ops/connector-wiring-4apps/MATRIX.md).
 *
 * DOMAIN SPLIT (verified in this repo, src/lib/branding.ts): ONE codebase
 * serves BOTH apps. `NEXT_PUBLIC_SITE_NAME` starting with "freechat" selects
 * the FreeChat Uncensored brand (black/lime, https://freechatuncensored.com);
 * otherwise the Anthony Uncensored brand (blue/silver,
 * https://anthonyuncensored.com). Per connectors-setup.ts, provider apps and
 * env NAMES are shared, but grants/vault cookies are PER-DOMAIN — a user
 * connects separately on each domain. Everything in this overlay therefore
 * covers BOTH themes/deployments; there is no separate Freechat repo.
 *
 * TEAM ACCESS (Tony's order, Dec 30, 2026): team connector access runs
 * through the house Secure Vault pattern. Credential VALUES live only in
 * the vault / platform env stores; this file holds env-var NAMES and
 * status only. Never commit a value.
 *
 * HONESTY RULE: `houseState` below is the HOUSE-side state (Muse seat
 * proof record). SEATED-PROVEN means proven in Anthony Asi's env on the
 * house seat (Dec 26, 2026) — it does NOT mean seated in THIS app. For this
 * app every house lane is SPEC-ONLY until it is seated here and proof-called
 * from here.
 */

export type HouseState =
  | "SEATED-PROVEN-IN-AA" // proven in Anthony Asi's env (house seat, Dec 26, 2026); not seated in this app
  | "SEATED-UNPROVEN-IN-AA"
  | "SPEC-ONLY"
  | "BLOCKED"
  | "EXCLUDED";

export interface HouseOverlayEntry {
  id: string;
  name: string;
  /** Mirrors connectors-catalog.ts ConnectorDef shape for the new entries. */
  auth: "api-key" | "oauth" | "mcp" | "keyless";
  envNames: string[];
  houseState: HouseState;
  blocker?: string;
  note?: string;
}

const e = (
  id: string,
  name: string,
  auth: HouseOverlayEntry["auth"],
  envNames: string[],
  houseState: HouseState,
  extra?: Partial<HouseOverlayEntry>
): HouseOverlayEntry => ({ id, name, auth, envNames, houseState, ...extra });

/** House lanes MISSING from CONNECTOR_CATALOG (101 entries) — added here. */
export const HOUSE_CATALOG_ADDITIONS: HouseOverlayEntry[] = [
  e("venice", "Venice", "api-key", ["VENICE_API_KEY"], "SEATED-PROVEN-IN-AA"),
  e("unorouter", "UnoRouter", "api-key", ["UNOROUTER_API_KEY"], "SEATED-PROVEN-IN-AA"),
  e("instaport", "Instaport", "mcp", [], "SPEC-ONLY", {
    note: "Hosted MCP endpoint https://mcp.instaport.ai/mcp. Connected + market-data proof PASSED on the Muse side Dec 29, 2026; portfolio side UNPROVEN. App-side auth arrangement is an open item — no key invented. Read-only research; never trades. Spec: ~/workspace/launch-ops/instaport-wiring/WIRING-SPEC.md. Intended surface: the agent chat in BOTH themes (Anthony Uncensored + Freechat).",
  }),
  e("webcad", "WebCAD (Web Caddy)", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse-side access is the connector CLI; its connector doc states NO app-side API/MCP route, so an app integration needs WebCAD's own account/API arrangement — none invented here.",
  }),
  e("antcoin", "AntCoin Chain Data", "keyless", [], "SPEC-ONLY", {
    note: "Keyless public lanes (GoPlus / Robinhood Chain RPC / GeckoTerminal). Read-only; never trades.",
  }),
  e("kraken", "Kraken (public market data)", "keyless", [], "SPEC-ONLY", {
    note: "Keyless public API. Read-only by design; never trades.",
  }),
  e("house-properties", "House Properties MCP", "mcp", [], "SPEC-ONLY", {
    note: "Local MCP server on the house seat; apps use its MCP/HTTP face, not env.",
  }),
  e("literature", "Literature MCP", "mcp", [], "SPEC-ONLY", {
    note: "Local MCP server over keyless public lanes.",
  }),
  e("mesh", "Mesh Cloud MCP", "mcp", [], "SPEC-ONLY", {
    note: "Local MCP server present on the house seat; no client proof run on record.",
  }),
  e("modal", "Modal", "api-key", ["MODAL_TOKEN_ID", "MODAL_TOKEN_SECRET"], "SPEC-ONLY", {
    note: "Rig-side pair BY DESIGN — never seat into a web app env. Apps reach Modal through the house media-engine lane.",
  }),
  e("elevenlabs-voice", "ElevenLabs (voice)", "api-key", ["ELEVENLABS_API_KEY"], "SEATED-PROVEN-IN-AA", {
    note: "The catalog already carries an `elevenlabs` entry (wired: false). This overlay entry marks the VOICE wiring as the priority item (Tony, Dec 30, 2026): see src/lib/voice-elevenlabs.ts. House lane is seated + proof-PASS on the Muse side. Audiobooks NEVER route to ElevenLabs (owner ruling, Nov 4, 2026).",
  }),
  e("prophecy_ai", "Prophecy AI", "oauth", [], "SPEC-ONLY", {
    note: "Sports data across MLB, NFL, NBA and NHL: schedules, standings, lineups, team and player stats, box scores. Tony flagged it Dec 30, 2026 as a priority lane for the prediction and trading desks — read-only research input to the prediction desk; never a trade signal by itself and never advice copy. Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY.",
  }),
  e("fizzy", "Fizzy", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Boards and cards project tracking.",
  }),
  e("wix", "Wix", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Website management lane. Backup only — house properties serve through Obsidian City.",
  }),
  e("typeform", "Typeform", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Forms and surveys, response analysis.",
  }),
  e("partypal", "PartyPal", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Party planning: invitations, guest responses, budgets, vendors.",
  }),
  e("peristyle_grocery_cart", "Peristyle Grocery Cart", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Recipes and meal plans matched to Kroger or Walmart products, pantry tracking.",
  }),
  e("dmi_tools", "DMI Tools", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Diamond core drill bit catalog search, availability and retail pricing — field business lane.",
  }),
  e("within", "Within", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Live stock, prices, sizes and delivered cost from independent boutiques.",
  }),
  e("withings", "Withings", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Health measurements: weight, blood pressure, heart rate, steps, sleep, workouts, ECG.",
  }),
  e("estimatekit", "EstimateKit", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Customers, estimates from templates and price books, jobs and invoices — field business lane.",
  }),
  e("gift_genius", "Gift Genius", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Gift ideas by interest, occasion and budget.",
  }),
  e("playdrop", "PlayDrop", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Browser game publishing, shareable play links, leaderboards/saves/multiplayer SDK.",
  }),
  e("wigoo", "Wigoo", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. Travel eSIM plans by country and region.",
  }),
  e("help_me_find_jobs", "Help Me Find Jobs", "oauth", [], "SPEC-ONLY", {
    note: "Connected on the Muse side Dec 30, 2026 (Tony). Muse platform connection only — no app-side API/MCP route established for this app, no env names or capabilities invented. SPEC-ONLY. US job listings search, bookmarks, application tracking.",
  }),
];

/** House lanes whose catalog entry exists but whose catalog `wired` flag or
 *  presence conflicts with the house proof record. The house record governs. */
export const HOUSE_CATALOG_CORRECTIONS: HouseOverlayEntry[] = [
  e("deepgram", "Deepgram", "api-key", ["DEEPGRAM_API_KEY"], "BLOCKED", {
    blocker: "Catalog says wired: true; the house proof record says DEAD — verify returned 401 twice on Dec 26, 2026 (seated value is likely the key ID, not the one-time secret). Do not treat Deepgram as working until a re-seated credential passes a proof call.",
  }),
  e("cursor-grok", "Cursor Grok", "api-key", [], "EXCLUDED", {
    note: "REMOVED by owner order Nov 5, 2026 (xAI retired). Its presence in CONNECTOR_CATALOG is flagged here: never wire, never re-seat. (Same for xAI, which the catalog correctly omits.)",
  }),
  e("neon", "Neon", "api-key", ["NEON_API_KEY"], "SEATED-UNPROVEN-IN-AA", {
    note: "Catalog says wired: true; house-side live proof was INCONCLUSIVE Dec 26, 2026 (API host timeouts). Credential is seated in authd and retrievable; a fresh proof read is owed before calling this lane proven anywhere.",
  }),
  e("brevo", "Brevo", "api-key", ["BREVO_API_KEY"], "SEATED-UNPROVEN-IN-AA", {
    blocker: "Seated in AA; proof FAIL — Brevo IP allowlist rejects the house egress (401). Owner step: add egress IPs at app.brevo.com/security/authorised_ips or lift the check.",
  }),
  e("nvidia", "NVIDIA Build API", "api-key", ["NVIDIA_API_KEY"], "SEATED-UNPROVEN-IN-AA", {
    blocker: "Credential accepted (models read OK); app-side proof inconclusive; helper proof model retired 2026-11-18. Evaluation-only terms.",
  }),
  e("abliteration", "Abliteration", "api-key", ["ABLITERATION_API_KEY"], "SEATED-UNPROVEN-IN-AA", {
    blocker: "Host timed out on every proof attempt Dec 26, 2026; proof owed since Dec 13, 2026.",
  }),
  e("atlassian", "Atlassian", "api-key", ["ATLASSIAN_API_TOKEN"], "BLOCKED", {
    blocker: "Credential seated but REJECTED — verify 401 (token expired). Re-seat via Secure Vault flow.",
  }),
  e("hackerone", "HackerOne", "api-key", ["HACKERONE_API_USERNAME", "HACKERONE_API_TOKEN"], "BLOCKED", {
    blocker: "Credential seated but REJECTED — 401. Needs the combined Basic-form re-seat via Secure Vault (standing owner packet D-2).",
  }),
  e("devpost", "Devpost", "mcp", ["DEVPOST_API_KEY"], "BLOCKED", {
    blocker: "Credential seated but REJECTED — hosted MCP endpoint 403. Team-side registration check owed.",
  }),
  e("square", "Square", "api-key", ["SQUARE_ACCESS_TOKEN"], "SEATED-PROVEN-IN-AA", {
    note: "READ/STATUS ONLY — the Square money rail is CLOSED (owner ruling, Oct 26, 2026), whatever any catalog flag implies about payments.",
  }),
];

/** House lanes with no catalog entry and a hard blocker (for completeness of
 *  the seating map; full blocker list in the MATRIX). */
export const HOUSE_BLOCKED: HouseOverlayEntry[] = [
  e("activecampaign", "ActiveCampaign", "api-key", ["ACTIVECAMPAIGN_API_KEY", "ACTIVECAMPAIGN_API_URL"], "BLOCKED", { blocker: "NOT_SEATED — seat via Secure Vault flow." }),
  e("ahrefs", "Ahrefs", "api-key", ["AHREFS_API_KEY"], "BLOCKED", { blocker: "NOT_SEATED — seat via Secure Vault flow." }),
  e("backblaze-b2", "Backblaze B2", "api-key", ["B2_APPLICATION_KEY_ID", "B2_APPLICATION_KEY"], "BLOCKED", { blocker: "NOT_SEATED — seat via Secure Vault flow." }),
  e("basecamp", "Basecamp", "api-key", ["BASECAMP_ACCESS_TOKEN"], "BLOCKED", { blocker: "NOT_SEATED — seat via Secure Vault flow." }),
  e("call-e", "CALL-E (AI Rudder)", "api-key", ["CALL_E_API_KEY"], "BLOCKED", { blocker: "NOT_SEATED — seat via Secure Vault flow." }),
  e("intercom", "Intercom", "api-key", ["INTERCOM_ACCESS_TOKEN"], "BLOCKED", { blocker: "NOT_SEATED — seat via Secure Vault flow." }),
  e("mailerlite", "MailerLite", "api-key", ["MAILERLITE_API_KEY"], "BLOCKED", { blocker: "NOT_SEATED — seat via Secure Vault flow." }),
  e("meta-model-api", "Meta Model API", "api-key", ["META_MODEL_API_KEY"], "BLOCKED", { blocker: "NOT_SEATED — seat via Secure Vault flow when Tony names it." }),
  e("tailscale-api", "Tailscale API", "api-key", ["TAILSCALE_API_KEY"], "BLOCKED", { blocker: "NOT_SEATED — seat via Secure Vault flow." }),
  e("gemini", "Gemini (Google AI Studio)", "api-key", ["GEMINI_API_KEY"], "BLOCKED", { blocker: "BLOCKED-CREDENTIAL-ROUTE — authd policy block S693585. Seat the real value via the vault flow into each target env." }),
  e("bugcrowd", "Bugcrowd", "api-key", ["BUGCROWD_API_TOKEN"], "BLOCKED", { blocker: "NOT_SEATED — mint + seat is a browser item (Dec 29: saved web password rejected; no Google sign-in door)." }),
  e("intigriti", "Intigriti", "api-key", ["INTIGRITI_API_TOKEN"], "BLOCKED", { blocker: "NOT_SEATED — PAT minted Dec 29, 2026 but value never captured; capture/seat via the vault flow." }),
  e("yeswehack", "YesWeHack", "api-key", ["YESWEHACK_API_TOKEN"], "BLOCKED", { blocker: "NOT_SEATED — hunter accounts cannot mint PATs at the provider (role-gated)." }),
  e("tigris", "Tigris", "api-key", ["TIGRIS_ACCESS_KEY_ID", "TIGRIS_SECRET_ACCESS_KEY"], "BLOCKED", { blocker: "Account does not exist yet — signup first, then vault seating." }),
  e("hackenproof", "HackenProof", "api-key", ["HACKENPROOF_API_KEY"], "BLOCKED", { blocker: "Docs-only scaffold — no live API lane built. Env name PROPOSED." }),
  e("kaggle", "Kaggle", "api-key", ["KAGGLE_API_TOKEN"], "BLOCKED", { blocker: "Docs-only scaffold — no live API lane built. Env name PROPOSED." }),
  e("webagent", "Web Agent (Lenovo)", "mcp", [], "BLOCKED", { blocker: "Host lane, not an app credential; the Lenovo host is dark per the standing record." }),
];

export const HOUSE_OVERLAY_ALL = [
  ...HOUSE_CATALOG_ADDITIONS,
  ...HOUSE_CATALOG_CORRECTIONS,
  ...HOUSE_BLOCKED,
];
