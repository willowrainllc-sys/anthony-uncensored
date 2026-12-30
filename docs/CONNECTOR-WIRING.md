# Connector wiring — Anthony Uncensored + FreeChat (branch `feat/connector-wiring`, from `master`)

Built Dec 30, 2026 under Tony's direct orders (Dec 29 ~23:46–23:57 CST and
Dec 30 ~00:07–00:17 CST). **Nothing in this branch is deployed or merged.**
States are the honest house states from the MATRIX
(`~/workspace/launch-ops/connector-wiring-4apps/MATRIX.md`) and the Dec 26,
2026 duplication STATUS board. A connector is never "active" in either app
just because it is listed.

## Freechat's home — verified in this repo (read-back, Dec 30, 2026)

Freechat Uncensored has **no separate repo**. Selena's report (Dec 24
verification) is confirmed by this repo's own code on `master`:

- `src/lib/branding.ts` — "Brand identity per deployment. Same
  features/buttons/dashboards both apps, different looks": when
  `NEXT_PUBLIC_SITE_NAME` starts with "freechat", the brand is FreeChat
  Uncensored (black/lime chat-bubble, default URL
  `https://freechatuncensored.com`); otherwise Anthony Uncensored
  (blue/silver "A", `https://anthonyuncensored.com`). One codebase, two
  deployments (per-project env), theme split by deployment/domain.
- `src/lib/connectors-setup.ts` — names BOTH domains
  (`anthonyuncensored.com`, `freechatuncensored.com`); provider apps and
  env names are shared, grants/vault cookies are per-domain.
- `proxy.ts` is a pass-through (no domain logic) and `next.config.ts` has
  no rewrites — the split is env/brand-level, exactly as above.
- The older `Gen-x-sys/Freechat-uncensored` project exists (private, sole
  repo on that account) but is **not** the live source — access-blocked /
  wrong repo per Selena; this `master` tree is the live source for both
  domains. (GitHub code search returned incomplete/zero results during
  this run and was not relied on; the tree reads above are the evidence.)

Live branch note: this app's live branch is **`master`** (default), not
`main` — this wiring branch was created from `master`.

## What already existed in this repo

A full connector system in `src/lib/`: `connectors-catalog.ts` (101
entries in a `ConnectorDef` shape — 19 flagged `wired: true`),
`connector-tools.ts` (34KB), `connectors-oauth.ts`, `connectors-vault.ts`
(per-user AES-256-GCM encrypted vault in httpOnly cookies),
`connectors-setup.ts` (honest setup checklist). Stack: Next.js 16 +
TypeScript, better-auth, Supabase, Drizzle, Stripe.

House-record conflicts with the catalog, flagged in the overlay (the house
proof record governs):

- **deepgram** — catalog says `wired: true`; house proof says DEAD
  (verify 401 twice, Dec 26, 2026).
- **neon** — catalog says `wired: true`; house live proof was inconclusive
  (API host timeouts, Dec 26, 2026).
- **cursor-grok** — present in the catalog; REMOVED by owner order
  Nov 5, 2026 (xAI retired). Never wire, never re-seat.
- Catalog is missing several house lanes (venice, unorouter, instaport,
  antcoin, kraken, house-properties, literature, mesh, modal, webcad) —
  added in the overlay.

## What this branch adds

| File | What it is |
|---|---|
| `src/lib/connectors-house-registry.ts` | House overlay in the catalog's spirit: additions (missing house lanes), corrections (house state vs catalog flags), and the blocked set with blockers named. Header encodes the domain split + the Secure Vault team-access pattern. States are house-side: proven-in-AA does NOT mean seated in this app. |
| `src/lib/voice-elevenlabs.ts` | ElevenLabs voice module (PRIORITY item): `speak()` TTS + `transcribe()` STT for the chat surfaces of BOTH themes. Env name `ELEVENLABS_API_KEY` only. Labeled SPEC-ONLY for this app until seated + proof-called here. Audiobooks never route to ElevenLabs (owner ruling, Nov 4, 2026). |
| `src/lib/connectors-user-connect.ts` | User-connect classification: the existing OAuth/vault system already makes catalog OAuth entries per-user-connectable (per domain); every house API-key lane is classified house-account-only and must not be offered on a user connect screen. |
| `docs/CONNECTOR-WIRING.md` | This file. |

## Team access (Secure Vault pattern)

Per Tony's Dec 30, 2026 order, the whole team gets these connectors on the
backend through the house Secure Vault so each teammate can update their
own systems and the big-four apps with the same set. Repos hold env NAMES
and status only; values move exclusively through vault flows.

## Remaining gaps for these apps

- Merge + deploy decisions are Tony's. (House serving law note: this repo
  currently deploys via Vercel per its own launch notes; any serving move
  is a separate owner decision — this branch changes no deploy config.)
- No house lane is seated in this app yet; each needs its vault-flow
  seating + a proof call from this deployment before its state can rise
  above SPEC-ONLY here.
- Instaport app-side auth arrangement does not exist on record;
  portfolio side unproven.
- 23 connectors stay BLOCKED house-wide for the reasons named in the
  overlay (vault-flow seating, rejected/dead credentials, provider-side
  mint limits, no-lane scaffolds, Lenovo host down).
