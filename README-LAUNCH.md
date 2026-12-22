# Anthony Uncensored — launch notes

Production domain: **https://anthonyuncensored.com**

## What is wired

- **Chat** — streaming, saved history, 90-day sessions, welcome + verification email.
- **Social login** — Google, GitHub, Discord, Facebook, Microsoft, Apple. Each
  button renders only when its env credentials are present.
- **Create** — text-to-image generation with a graceful setup message when no
  Hugging Face key is configured.
- **Storage** — Supabase public `media` bucket for generated images.
- **SEO** — title, description, canonical, Open Graph, Twitter cards, JSON-LD,
  `robots.txt`, `sitemap.xml`.
- **PWA** — manifest, maskable icons, Apple touch icon, install prompt.
- **Ads** — env-gated AdSense slots (header/sidebar/landing) plus `ads.txt` from env.

## OAuth redirect URIs

Register these exact URLs in each provider console:

| Provider | Production redirect URI | Local redirect URI |
| --- | --- | --- |
| Google | `https://anthonyuncensored.com/api/auth/callback/google` | `http://localhost:4000/api/auth/callback/google` |
| GitHub | `https://anthonyuncensored.com/api/auth/callback/github` | `http://localhost:4000/api/auth/callback/github` |
| Discord | `https://anthonyuncensored.com/api/auth/callback/discord` | `http://localhost:4000/api/auth/callback/discord` |
| Facebook | `https://anthonyuncensored.com/api/auth/callback/facebook` | `http://localhost:4000/api/auth/callback/facebook` |
| Microsoft | `https://anthonyuncensored.com/api/auth/callback/microsoft` | `http://localhost:4000/api/auth/callback/microsoft` |
| Apple | `https://anthonyuncensored.com/api/auth/callback/apple` | `http://localhost:4000/api/auth/callback/apple` |

Env var names per provider are listed in `.env.example.launch`.

## Ads

Slots support Google AdSense (`NEXT_PUBLIC_ADSENSE_CLIENT_ID`,
`NEXT_PUBLIC_ADSENSE_SLOT_BANNER`) and any other network via
`NEXT_PUBLIC_AD_HTML`. `ads.txt` is served from the `ADS_TXT` env var.

> Note: an uncensored app may not be eligible for AdSense. The slot code is
> provider-agnostic so another ad network can be used without changes.

## Remaining manual steps

1. Create each OAuth client above and add both redirect URIs.
2. Set the production env vars in Vercel (names in `.env.example.launch`).
3. Add a Hugging Face token (`HUGGINGFACE_API_KEY`) to enable Create.
4. Add a Resend key (`RESEND_API_KEY`, `EMAIL_FROM`) to send real email.
5. Add an AdSense publisher ID + slot, and the `ADS_TXT` line.
6. Verify the domain in Google Search Console (optional:
   `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`).
