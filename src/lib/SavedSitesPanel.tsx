"use client";
// Saved Sites panel for Anthony Uncensored + FreeChat dashboards.
// Mount: <SavedSitesPanel/> in connectors/settings page, or a
// <div data-saved-sites-mount/> + saved-sites-panel.js script.
// Same 152 sites/bridges as Vision + ASI (registry.json, sync.mjs).
// No secrets. Muse cards still owner-tap-only, cannot transfer.
import React, { useState } from 'react';

export const SAVED_SITES: [string, string, string][] = [
  ['yahoo.com', 'Yahoo Finance', 'query1.finance.yahoo.com'],
  ['coinbase.com', 'Coinbase', 'api.exchange.coinbase.com'],
  ['coingecko.com', 'CoinGecko', 'api.coingecko.com'],
  ['dexscreener.com', 'DexScreener', 'api.dexscreener.com'],
  ['geckoterminal.com', 'GeckoTerminal', 'api.geckoterminal.com'],
  ['pump.fun', 'pump.fun', 'frontend-api-v3.pump.fun'],
  ['tradingview.com', 'TradingView', 'www.tradingview.com'],
  ['solana.com', 'Solana RPC', 'api.mainnet-beta.solana.com'],
  ['paraswap.io', 'ParaSwap', 'apiv5.paraswap.io'],
  ['solscan.io', 'Solscan', 'solscan.io'],
  ['etherscan.io', 'Etherscan', 'etherscan.io'],
  ['youtube.com', 'YouTube', 'www.youtube.com'],
  ['google.com', 'Google News', 'news.google.com'],
  ['open-meteo.com', 'Open-Meteo', 'api.open-meteo.com'],
  ['openstreetmap.org', 'OpenStreetMap', 'nominatim.openstreetmap.org'],
  ['ticketmaster.com', 'Ticketmaster', 'www.ticketmaster.com'],
  ['eventbrite.com', 'Eventbrite', 'www.eventbrite.com'],
  ['binance.com', 'Binance', 'api.binance.com'],
  ['kraken.com', 'Kraken', 'api.kraken.com'],
  ['robinhood.com', 'Robinhood', 'agent.robinhood.com'],
  ['jup.ag', 'Jupiter', 'quote-api.jup.ag'],
  ['raydium.io', 'Raydium', 'api-v3.raydium.io'],
  ['birdeye.so', 'Birdeye', 'public-api.birdeye.so'],
  ['coinmarketcap.com', 'CoinMarketCap', 'pro-api.coinmarketcap.com'],
  ['blockchain.com', 'Blockchain.com', 'api.blockchain.info'],
  ['mempool.space', 'mempool.space', 'mempool.space'],
  ['phantom.app', 'Phantom', 'phantom.app'],
  ['metamask.io', 'MetaMask', 'metamask.io'],
  ['solflare.com', 'Solflare', 'solflare.com'],
  ['xverse.app', 'Xverse', 'xverse.app'],
  ['unisat.io', 'UniSat', 'unisat.io'],
  ['cash.app', 'Cash App', 'cash.app'],
  ['stripe.com', 'Stripe', 'api.stripe.com'],
  ['squareup.com', 'Square', 'connect.squareup.com'],
  ['paypal.com', 'PayPal', 'api-m.paypal.com'],
  ['facebook.com', 'Facebook', 'graph.facebook.com'],
  ['instagram.com', 'Instagram', 'graph.instagram.com'],
  ['tiktok.com', 'TikTok', 'open.tiktokapis.com'],
  ['x.com', 'X', 'api.x.com'],
  ['threads.net', 'Threads', 'graph.threads.net'],
  ['reddit.com', 'Reddit', 'oauth.reddit.com'],
  ['discord.com', 'Discord', 'discord.com'],
  ['telegram.org', 'Telegram', 'api.telegram.org'],
  ['whatsapp.com', 'WhatsApp', 'graph.facebook.com'],
  ['linkedin.com', 'LinkedIn', 'api.linkedin.com'],
  ['pinterest.com', 'Pinterest', 'api.pinterest.com'],
  ['snapchat.com', 'Snapchat', 'businessapi.snapchat.com'],
  ['twitch.tv', 'Twitch', 'api.twitch.tv'],
  ['github.com', 'GitHub', 'api.github.com'],
  ['gitlab.com', 'GitLab', 'gitlab.com'],
  ['vercel.com', 'Vercel', 'api.vercel.com'],
  ['netlify.com', 'Netlify', 'api.netlify.com'],
  ['cloudflare.com', 'Cloudflare', 'api.cloudflare.com'],
  ['supabase.com', 'Supabase', 'api.supabase.com'],
  ['firebase.google.com', 'Firebase', 'firebase.googleapis.com'],
  ['huggingface.co', 'Hugging Face', 'huggingface.co'],
  ['replicate.com', 'Replicate', 'api.replicate.com'],
  ['ollama.com', 'Ollama', 'ollama.com'],
  ['docker.com', 'Docker', 'hub.docker.com'],
  ['npmjs.com', 'npm', 'registry.npmjs.org'],
  ['pypi.org', 'PyPI', 'pypi.org'],
  ['stackoverflow.com', 'Stack Overflow', 'api.stackexchange.com'],
  ['replit.com', 'Replit', 'replit.com'],
  ['lovable.dev', 'Lovable', 'lovable.dev'],
  ['figma.com', 'Figma', 'api.figma.com'],
  ['canva.com', 'Canva', 'api.canva.com'],
  ['openai.com', 'OpenAI', 'api.openai.com'],
  ['anthropic.com', 'Anthropic', 'api.anthropic.com'],
  ['groq.com', 'Groq', 'api.groq.com'],
  ['openrouter.ai', 'OpenRouter', 'openrouter.ai'],
  ['elevenlabs.io', 'ElevenLabs', 'api.elevenlabs.io'],
  ['runwayml.com', 'Runway', 'api.dev.runwayml.com'],
  ['midjourney.com', 'Midjourney', 'www.midjourney.com'],
  ['stability.ai', 'Stability AI', 'api.stability.ai'],
  ['deepseek.com', 'DeepSeek', 'api.deepseek.com'],
  ['venice.ai', 'Venice', 'api.venice.ai'],
  ['together.ai', 'Together AI', 'api.together.xyz'],
  ['bbc.com', 'BBC', 'www.bbc.com'],
  ['cnn.com', 'CNN', 'www.cnn.com'],
  ['foxnews.com', 'Fox News', 'www.foxnews.com'],
  ['bloomberg.com', 'Bloomberg', 'www.bloomberg.com'],
  ['cnbc.com', 'CNBC', 'www.cnbc.com'],
  ['wsj.com', 'WSJ', 'www.wsj.com'],
  ['nytimes.com', 'NYT', 'api.nytimes.com'],
  ['apnews.com', 'AP News', 'apnews.com'],
  ['reuters.com', 'Reuters', 'www.reuters.com'],
  ['wikipedia.org', 'Wikipedia', 'en.wikipedia.org'],
  ['duckduckgo.com', 'DuckDuckGo', 'duckduckgo.com'],
  ['bing.com', 'Bing', 'www.bing.com'],
  ['amazon.com', 'Amazon', 'www.amazon.com'],
  ['ebay.com', 'eBay', 'api.ebay.com'],
  ['etsy.com', 'Etsy', 'openapi.etsy.com'],
  ['shopify.com', 'Shopify', '{store}.myshopify.com'],
  ['walmart.com', 'Walmart', 'www.walmart.com'],
  ['target.com', 'Target', 'www.target.com'],
  ['bestbuy.com', 'Best Buy', 'api.bestbuy.com'],
  ['mac.bid', 'MAC.BID', 'www.mac.bid'],
  ['printful.com', 'Printful', 'api.printful.com'],
  ['printify.com', 'Printify', 'api.printify.com'],
  ['notion.so', 'Notion', 'api.notion.com'],
  ['slack.com', 'Slack', 'slack.com'],
  ['zoom.us', 'Zoom', 'api.zoom.us'],
  ['dropbox.com', 'Dropbox', 'api.dropboxapi.com'],
  ['microsoft.com', 'Microsoft', 'graph.microsoft.com'],
  ['apple.com', 'Apple', 'api.apple-cloudkit.com'],
  ['atlassian.com', 'Atlassian', 'api.atlassian.com'],
  ['trello.com', 'Trello', 'api.trello.com'],
  ['asana.com', 'Asana', 'app.asana.com'],
  ['airtable.com', 'Airtable', 'api.airtable.com'],
  ['zapier.com', 'Zapier', 'zapier.com'],
  ['make.com', 'Make', 'www.make.com'],
  ['brevo.com', 'Brevo', 'api.brevo.com'],
  ['mailchimp.com', 'Mailchimp', 'us1.api.mailchimp.com'],
  ['sendgrid.com', 'SendGrid', 'api.sendgrid.com'],
  ['resend.com', 'Resend', 'api.resend.com'],
  ['activecampaign.com', 'ActiveCampaign', '{account}.api-us1.com'],
  ['hubspot.com', 'HubSpot', 'api.hubapi.com'],
  ['ahrefs.com', 'Ahrefs', 'api.ahrefs.com'],
  ['semrush.com', 'Semrush', 'api.semrush.com'],
  ['zillow.com', 'Zillow', 'www.zillow.com'],
  ['realtor.com', 'Realtor.com', 'www.realtor.com'],
  ['apartments.com', 'Apartments.com', 'www.apartments.com'],
  ['hotpads.com', 'HotPads', 'hotpads.com'],
  ['indeed.com', 'Indeed', 'www.indeed.com'],
  ['craigslist.org', 'Craigslist', 'www.craigslist.org'],
  ['menards.com', 'Menards', 'www.menards.com'],
  ['homedepot.com', 'Home Depot', 'www.homedepot.com'],
  ['lowes.com', 'Lowe\'s', 'www.lowes.com'],
  ['weather.gov', 'NWS Weather.gov', 'api.weather.gov'],
  ['weather.com', 'Weather.com', 'api.weather.com'],
  ['accuweather.com', 'AccuWeather', 'dataservice.accuweather.com'],
  ['mapquest.com', 'MapQuest', 'www.mapquestapi.com'],
  ['waze.com', 'Waze', 'www.waze.com'],
  ['uber.com', 'Uber', 'api.uber.com'],
  ['doordash.com', 'DoorDash', 'www.doordash.com'],
  ['grubhub.com', 'Grubhub', 'www.grubhub.com'],
  ['instacart.com', 'Instacart', 'connect.instacart.com'],
  ['airbnb.com', 'Airbnb', 'www.airbnb.com'],
  ['expedia.com', 'Expedia', 'www.expedia.com'],
  ['booking.com', 'Booking.com', 'www.booking.com'],
  ['bugcrowd.com', 'Bugcrowd', 'api.bugcrowd.com'],
  ['hackerone.com', 'HackerOne', 'api.hackerone.com'],
  ['kaggle.com', 'Kaggle', 'www.kaggle.com'],
  ['producthunt.com', 'Product Hunt', 'api.producthunt.com'],
  ['fiverr.com', 'Fiverr', 'www.fiverr.com'],
  ['upwork.com', 'Upwork', 'www.upwork.com'],
  ['godaddy.com', 'GoDaddy', 'api.godaddy.com'],
  ['namecheap.com', 'Namecheap', 'api.namecheap.com'],
  ['namesilo.com', 'NameSilo', 'www.namesilo.com'],
  ['tailscale.com', 'Tailscale', 'api.tailscale.com'],
  ['oracle.com', 'Oracle Cloud', 'cloud.oracle.com'],
  ['amazonaws.com', 'AWS', 'aws.amazon.com'],
];

export default function SavedSitesPanel() {
  const [q, setQ] = useState('');
  const list = SAVED_SITES.filter(
    ([d, n]) => (d + ' ' + n).toLowerCase().includes(q.toLowerCase()));
  return (
    <section data-saved-sites={SAVED_SITES.length}
      style={{ marginTop: 12, border: '1px solid rgba(216,255,61,.35)',
        borderRadius: 14, padding: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <b>SAVED SITES · {SAVED_SITES.length}</b>
        <span style={{ opacity: .75, fontSize: 11 }}>
          synced Vision · ASI · Anthony · FreeChat — same bridges</span>
      </div>
      <input type="search" value={q} onChange={e => setQ(e.target.value)}
        placeholder="Search saved sites…" aria-label="Search saved sites"
        style={{ width: '100%', margin: '10px 0', padding: '8px 10px', borderRadius: 10 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 8 }}>
        {list.map(([domain, name, bridge]) => (
          <div key={domain} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: 8, borderRadius: 10 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img width={22} height={22} alt="" loading="lazy"
              src={`https://www.google.com/s2/favicons?domain=${domain}&sz=64`} />
            <span style={{ minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 12 }}>{name}</b>
              <small style={{ opacity: .7, fontSize: 10 }}>{domain} · {bridge}</small>
            </span>
            <span style={{ marginLeft: 'auto', fontSize: 9, fontWeight: 700,
              color: '#0a0f05', background: '#d8ff3d', borderRadius: 99, padding: '2px 7px' }}>ALLOW</span>
          </div>
        ))}
      </div>
      <p style={{ opacity: .7, fontSize: 11 }}>
        Signed-in open/read auto-allow, no popups. Money = Ask. Muse
        “Always allow this site” cards still need your tap in Muse — they
        don’t transfer between apps.</p>
    </section>
  );
}
