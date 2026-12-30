import "server-only";

/**
 * USER-FACING CONNECT SURFACE — classification for this codebase.
 * Tony's order, Dec 30, 2026 (~00:17 CST): the apps show the connectors
 * openly so END USERS can connect THEIR OWN accounts independently,
 * alongside Tony's house accounts (which stay tied to his accounts).
 *
 * WHAT ALREADY EXISTS HERE (do not rebuild): this repo already runs a
 * per-user connector system —
 *  - connectors-oauth.ts: OAUTH_PROVIDERS + per-provider env setup,
 *  - connectors-vault.ts: per-user encrypted vault (AES-256-GCM,
 *    httpOnly per-connector cookies, owner-stamped),
 *  - connectors-setup.ts: the honest setup checklist, with grants kept
 *    PER-DOMAIN (anthonyuncensored.com and freechatuncensored.com each
 *    hold their own vault cookies; provider apps + env names are shared),
 *  - connector-tools.ts: the tools the chat surface can call per grant.
 * The OAuth catalog entries (gmail, google-*, outlook, instagram, threads,
 * facebook, canva, figma, github, shopify, stripe, ...) are therefore
 * ALREADY per-user-connectable in design: a user connects their own
 * account through that system, on each domain separately.
 *
 * THIS FILE adds the classification for the HOUSE lanes in
 * connectors-house-registry.ts, which the existing system does not cover:
 * house API-key lanes are HOUSE-ACCOUNT-ONLY. End users get the FEATURE
 * (chat, voice, market research), never Tony's accounts, and these lanes
 * must not be offered on any user-facing connect screen.
 */

export const USER_CONNECT_CLASSIFICATION = {
  /** Per-user-connectable through the EXISTING oauth/vault system. */
  perUserConnectable:
    "Every OAuth entry in CONNECTOR_CATALOG (auth: 'oauth') — the user connects their own account via connectors-oauth.ts + connectors-vault.ts, per domain. No house credential is involved.",
  /** House-account-only: never offer to end users. */
  houseAccountOnly: [
    { group: "llm-lanes", ids: ["venice", "groq", "openrouter", "unorouter", "deepseek"], why: "House API keys power the apps' own brain; billed to the house." },
    { group: "voice", ids: ["elevenlabs"], why: "House voice lane; users get spoken replies, not the ElevenLabs account. Audiobooks never route here (owner ruling, Nov 4, 2026)." },
    { group: "market-research", ids: ["instaport", "antcoin", "kraken"], why: "House research data. Instaport per-user linking is NOT established on record — no capability invented; it stays house-account data until Instaport offers end-user linking." },
    { group: "ops-lanes", ids: ["huggingface", "netlify", "namesilo", "mapquest", "cloudflare", "facebook-graph", "printful", "brevo", "nvidia", "abliteration", "neon"], why: "House operations lanes; no end-user account concept applies." },
    { group: "server-lanes", ids: ["agentpit", "house-properties", "literature", "mesh", "modal", "webcad"], why: "Server-side / Muse-side lanes with no per-user credential. AgentPit stays paper-only (live trading HELD). WebCAD's doc states no app-side route." },
    { group: "money", ids: ["square"], why: "Read/status only — the Square money rail is CLOSED (owner ruling, Oct 26, 2026)." },
  ],
  /** Tony's own connector accounts stay tied to his accounts (Secure Vault
   *  pattern); the team's access runs through the vault, never through
   *  values in this repo. */
  houseAccountsNote:
    "House accounts are Tony's. Team access runs through the house Secure Vault; repos hold env NAMES and status only.",
} as const;
