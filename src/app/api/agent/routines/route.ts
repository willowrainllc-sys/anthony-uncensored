// AGENT-ROUTINES-1: big-three agent routines manifest (23 routines), public-safe, no secrets.
// Source: bigthree-routines-2026-12-24/routines.json (2026-12-24). Embedded, no runtime fs.
export const runtime = "nodejs";
const MANIFEST = {
  "apps": [
    "Anthony ASI",
    "Anthony Uncensored",
    "FreeChat Uncensored"
  ],
  "date": "2026-12-24",
  "gates": {
    "approve": "Save task, show Approve/Deny card with exact action; Allow runs saved args once, Deny runs nothing.",
    "connect": "If connector not granted, show Connect card and stop; resume after grant.",
    "none": "Run now, report proof.",
    "owner": "Owner-only tap/login/payment/identity step; agent prepares everything up to that tap."
  },
  "library": "bigthree-agent-routines",
  "routines": [
    {
      "category": "browser",
      "gate": "none",
      "id": "browser.open-site",
      "inputs": [
        "url_or_query"
      ],
      "name": "Open site in browser card",
      "on_failure": "Show browser-setup card with exact blocker; never fake a screenshot.",
      "proof": "final_url + title + screenshot",
      "schedule": "on-demand",
      "steps": [
        "Resolve URL or search query",
        "Check allowlist/authorized target",
        "Open browser card, watch live, Take the wheel / Hand it back",
        "Report final URL + title + screenshot proof"
      ],
      "tools": [
        "playwright",
        "/api/browser"
      ],
      "triggers": [
        "open browser",
        "open <url>",
        "go to <site>"
      ]
    },
    {
      "category": "browser",
      "gate": "none",
      "id": "browser.site-health",
      "inputs": [],
      "name": "Big-three site health check",
      "on_failure": "Report exact site/status; do not redeploy without approval.",
      "proof": "proof/playwright-check.json",
      "schedule": "hourly",
      "steps": [
        "Run allowlist harness: example.com + ASI + Anthony + FreeChat",
        "Record status/title/ms per site",
        "Alert only on non-200 or title change"
      ],
      "tools": [
        "playwright:automation-wired/playwright/check_sites.py"
      ],
      "triggers": [
        "check the sites",
        "are the apps up"
      ]
    },
    {
      "category": "browser",
      "gate": "none",
      "id": "browser.research-extract",
      "inputs": [
        "topic_or_urls"
      ],
      "name": "Research a page and extract facts",
      "on_failure": "Say what could not be read and what would unblock it.",
      "proof": "cited sources in report",
      "schedule": "on-demand",
      "steps": [
        "Search, open primary sources",
        "Extract facts with source + date",
        "Separate verified vs unverified",
        "Return ranked options, not a link dump"
      ],
      "tools": [
        "browser.search",
        "browser.open",
        "playwright"
      ],
      "triggers": [
        "research <topic>",
        "read this page",
        "compare <options>"
      ]
    },
    {
      "category": "browser",
      "gate": "approve",
      "id": "browser.form-own-account",
      "inputs": [
        "site",
        "fields"
      ],
      "name": "Fill a form on Anthony's own account",
      "on_failure": "Stop at login/MFA/payment wall; owner tap required.",
      "proof": "confirmation page/screenshot",
      "schedule": "on-demand",
      "steps": [
        "Open site, log in via saved login/Secure Vault only",
        "Fill fields, stop before submit",
        "Show approval card with exact values",
        "Submit only on Allow; read back confirmation"
      ],
      "tools": [
        "playwright",
        "browser card"
      ],
      "triggers": [
        "fill out <form>",
        "sign up for <service>",
        "update my <profile>"
      ]
    },
    {
      "category": "browser",
      "gate": "none",
      "id": "browser.screenshot-proof",
      "inputs": [
        "url"
      ],
      "name": "Screenshot proof of a live page",
      "on_failure": "Label mock/demo honestly; never pass a mockup as live.",
      "proof": "image file",
      "schedule": "on-demand",
      "steps": [
        "Load page fresh, wait for content",
        "Capture phone + desktop widths",
        "Show image with URL + timestamp"
      ],
      "tools": [
        "playwright"
      ],
      "triggers": [
        "show me",
        "screenshot <page>",
        "prove it is live"
      ]
    },
    {
      "category": "connector",
      "gate": "connect",
      "id": "connector.gmail-search",
      "inputs": [
        "query"
      ],
      "name": "Search Gmail",
      "on_failure": "Name missing grant/env; do not claim inbox empty on a failed read.",
      "proof": "message ids + dates",
      "schedule": "hourly watch + on-demand",
      "steps": [
        "If not granted: Connect card, stop",
        "Search, read matching messages",
        "Report sender/subject/date; verification codes only via protected reference flow",
        "Never reveal raw codes/passwords in chat"
      ],
      "tools": [
        "gmail connector",
        "/api/connectors"
      ],
      "triggers": [
        "check my gmail",
        "search email for <x>",
        "any new codes"
      ]
    },
    {
      "category": "connector",
      "gate": "connect",
      "id": "connector.calendar",
      "inputs": [
        "range_or_event"
      ],
      "name": "Calendar read / schedule",
      "on_failure": "Connect card if ungranted; confirm timezone America/Chicago.",
      "proof": "event id / list",
      "schedule": "daily 8am brief + on-demand",
      "steps": [
        "Read events in range",
        "For create/change: approval card with exact time/guests",
        "Create only on Allow, read back event id"
      ],
      "tools": [
        "google_calendar"
      ],
      "triggers": [
        "what is on my calendar",
        "schedule <event>",
        "remind me"
      ]
    },
    {
      "category": "connector",
      "gate": "approve",
      "id": "connector.github-work",
      "inputs": [
        "repo",
        "change"
      ],
      "name": "GitHub repo work",
      "on_failure": "Rebase anchors; never overwrite newer files wholesale; no model/source touch.",
      "proof": "commit sha + deploy status",
      "schedule": "on-demand",
      "steps": [
        "Read current head before editing",
        "Additive change, tests first",
        "Approval card before push/merge",
        "Verify deploy READY + live marker after push"
      ],
      "tools": [
        "github connector"
      ],
      "triggers": [
        "check the repo",
        "push the fix",
        "open a PR"
      ]
    },
    {
      "category": "connector",
      "gate": "connect",
      "id": "connector.stripe-read",
      "inputs": [
        "range"
      ],
      "name": "Stripe payments read-back",
      "on_failure": "Never call a payment link 'entitlement fixed' without webhook proof.",
      "proof": "payment/subscription ids",
      "schedule": "daily",
      "steps": [
        "Read payments/subscriptions/payouts",
        "Separate collect vs entitlement vs earning",
        "Report counts/amounts with dates"
      ],
      "tools": [
        "stripe connector"
      ],
      "triggers": [
        "did we get paid",
        "check subscriptions",
        "payment status"
      ]
    },
    {
      "category": "connector",
      "gate": "approve",
      "id": "connector.write-generic",
      "inputs": [
        "connector",
        "action",
        "exact_payload"
      ],
      "name": "Any connector write (send/post/update)",
      "on_failure": "Report exact provider error; do not retry a declined card.",
      "proof": "result id + read-back",
      "schedule": "on-demand",
      "steps": [
        "Save task with exact args first",
        "Approval card shows connector + exact payload",
        "Allow runs saved args once; Deny/expire runs nothing",
        "Read back result id"
      ],
      "tools": [
        "/api/connectors agent tools"
      ],
      "triggers": [
        "send <x>",
        "post <x>",
        "update <record>"
      ]
    },
    {
      "category": "task",
      "gate": "approve",
      "id": "task.create-save-approve",
      "inputs": [
        "task_text"
      ],
      "name": "Create, save, approve a task",
      "on_failure": "Label memory-only vs durable store honestly until DB seated.",
      "proof": "task id + status transitions",
      "schedule": "on-demand",
      "steps": [
        "Save task before executing (needs_approval for writes)",
        "Show Approve/Deny card",
        "Allow = done/run once; re-Allow blocked 409",
        "List tasks owner-scoped"
      ],
      "tools": [
        "/api/agent/tasks"
      ],
      "triggers": [
        "create task: <x>",
        "save this task",
        "my tasks"
      ]
    },
    {
      "category": "task",
      "gate": "owner",
      "id": "task.location-weather",
      "inputs": [],
      "name": "Location + live weather",
      "on_failure": "Never lecture Settings steps as the whole answer.",
      "proof": "coords source + weather read-back",
      "schedule": "on-demand",
      "steps": [
        "Show Allow-location card; Anthony taps Allow (web app cannot silently enable GPS)",
        "Coordinates to live weather",
        "Denied: ask city, still answer"
      ],
      "tools": [
        "geolocation card",
        "/api/weather"
      ],
      "triggers": [
        "turn on my location",
        "weather here",
        "where am I"
      ]
    },
    {
      "category": "task",
      "gate": "none",
      "id": "task.daily-brief",
      "inputs": [],
      "name": "Morning brief",
      "on_failure": "Label stale/unread sources; silence is not yes.",
      "proof": "brief with dated sources",
      "schedule": "daily 08:00 America/Chicago",
      "steps": [
        "Collect calendar, urgent mail, site health, money flags",
        "One short ranked brief, one decision at a time",
        "Share status with team"
      ],
      "tools": [
        "gmail",
        "calendar",
        "monitoring routines"
      ],
      "triggers": [
        "morning brief",
        "what do I have today"
      ]
    },
    {
      "category": "content",
      "gate": "none",
      "id": "content.draft-video",
      "inputs": [
        "topic",
        "app"
      ],
      "name": "Draft a short video + caption",
      "on_failure": "If generator not live, use screen recording/existing assets; label gaps.",
      "proof": "asset path + caption file",
      "schedule": "daily draft 18:30 CT",
      "steps": [
        "Hook in 2 seconds, real app proof on screen",
        "Caption with #ad + own-project disclosure",
        "No earnings/price/utility claims",
        "Save draft; approval needed before posting"
      ],
      "tools": [
        "existing commercials/assets",
        "comfyui when live"
      ],
      "triggers": [
        "make a video about <x>",
        "draft a post"
      ]
    },
    {
      "category": "content",
      "gate": "approve",
      "id": "content.post-approved",
      "inputs": [
        "media",
        "caption",
        "account",
        "time"
      ],
      "name": "Post approved content",
      "on_failure": "No auto-post without exact approval; declined card = stop that attempt.",
      "proof": "post URL",
      "schedule": "per approved item",
      "steps": [
        "Confirm exact media+caption+account+time",
        "Post via official route",
        "Log link + first metrics"
      ],
      "tools": [
        "official platform routes"
      ],
      "triggers": [
        "post it",
        "publish <draft>"
      ]
    },
    {
      "category": "content",
      "gate": "none",
      "id": "content.metrics-review",
      "inputs": [
        "range"
      ],
      "name": "Content metrics review",
      "on_failure": "No invented views; label unverified platform numbers.",
      "proof": "metrics table with dates",
      "schedule": "weekly",
      "steps": [
        "Pull views/comments/followers per post",
        "Compare to gate (meme test: 3x>1k or 1x>10k, 100 comments, 50 name votes)",
        "Recommend keep/kill/double-down"
      ],
      "tools": [
        "platform insights",
        "metrics.csv"
      ],
      "triggers": [
        "how did the videos do",
        "metrics"
      ]
    },
    {
      "category": "research",
      "gate": "none",
      "id": "research.market-scan",
      "inputs": [
        "niche"
      ],
      "name": "Market / competitor scan",
      "on_failure": "Respect stop-lists (e.g. no Nextdoor/unasked leads).",
      "proof": "ranked table with sources",
      "schedule": "weekly + on-demand",
      "steps": [
        "Find real competitors/leads with URLs",
        "Rank by fit, note no-website/no-app gaps",
        "No contacting anyone without approval of who + pitch"
      ],
      "tools": [
        "browser.search",
        "places"
      ],
      "triggers": [
        "what are they doing",
        "scan the market",
        "find leads"
      ]
    },
    {
      "category": "research",
      "gate": "none",
      "id": "research.price-check",
      "inputs": [
        "product",
        "store"
      ],
      "name": "Live price / availability check",
      "on_failure": "Search snippets do not establish live price/stock; say so.",
      "proof": "page URL + timestamp",
      "schedule": "on-demand",
      "steps": [
        "Read recent product page first",
        "Verify price/stock/date on page",
        "Report total with fees, not teaser price"
      ],
      "tools": [
        "browser.open",
        "shopping"
      ],
      "triggers": [
        "how much is <x>",
        "is <x> in stock"
      ]
    },
    {
      "category": "research",
      "gate": "none",
      "id": "research.meme-coin-watch",
      "inputs": [
        "token_or_concept"
      ],
      "name": "Meme-coin / token research watch",
      "on_failure": "Most meme coins go to zero; report base case honestly.",
      "proof": "dated metrics snapshot",
      "schedule": "daily during content test",
      "steps": [
        "Track volume/liquidity/holders from public sources",
        "No wash/fake volume/bot buys/undisclosed KOLs",
        "Creator-fee math only; no guaranteed-money claims",
        "Launch/spend = separate exact approval"
      ],
      "tools": [
        "browser.search",
        "dexscreener public pages"
      ],
      "triggers": [
        "meme coin update",
        "watch <token>"
      ]
    },
    {
      "category": "monitoring",
      "gate": "none",
      "id": "monitor.uptime",
      "inputs": [],
      "name": "Uptime + deploy monitor",
      "on_failure": "Empty/zero result = validate with broader control check before reporting no-news.",
      "proof": "timestamped status log",
      "schedule": "hourly",
      "steps": [
        "Health-check big three + feed/connectors endpoints",
        "Check latest deploy READY + live markers",
        "Alert on change only"
      ],
      "tools": [
        "playwright harness",
        "vercel"
      ],
      "triggers": [
        "monitor the apps",
        "deploy status"
      ]
    },
    {
      "category": "monitoring",
      "gate": "none",
      "id": "monitor.feed-tv",
      "inputs": [],
      "name": "Live TV / feed rotation check",
      "on_failure": "Deploy of channel changes needs Anthony approval.",
      "proof": "channel list + live/tap-only status",
      "schedule": "every 6h",
      "steps": [
        "Fetch feed, verify channel mix stocks/Republican-political/tech",
        "Broken/off-direction channels flagged for removal patch",
        "Honest LIVE badge only when embed verified live"
      ],
      "tools": [
        "/api/feed"
      ],
      "triggers": [
        "check live tv",
        "feeds working"
      ]
    },
    {
      "category": "monitoring",
      "gate": "connect",
      "id": "monitor.ads-money",
      "inputs": [],
      "name": "AdSense/AdMob + money flags",
      "on_failure": "No Ready/earning claim without console proof.",
      "proof": "dated console read-back",
      "schedule": "daily",
      "steps": [
        "Read Ready/Getting-ready, serving, earnings with dates",
        "Script added is not earning; collect is not entitlement",
        "Flag frozen/negative accounts before any fee"
      ],
      "tools": [
        "adsense/admob consoles",
        "stripe",
        "plaid"
      ],
      "triggers": [
        "ads earning",
        "money check"
      ]
    },
    {
      "category": "monitoring",
      "gate": "connect",
      "id": "monitor.inbox-watch",
      "inputs": [],
      "name": "Verification / urgent inbox watch",
      "on_failure": "Expired code = report expired; never use stale reset links.",
      "proof": "message date/subject",
      "schedule": "hourly",
      "steps": [
        "Scan for verification, security, billing notices",
        "Report one guard/decision at a time",
        "Codes only via protected reference flow"
      ],
      "tools": [
        "gmail connector"
      ],
      "triggers": [
        "watch my inbox"
      ]
    }
  ],
  "rules": [
    "Authorized/public/own accounts only. No stealth, evasion, CAPTCHA/MFA bypass, fake engagement, or access-control bypass.",
    "Tool-first: handle it, name the connector needed with a Connect card, or open browser setup. No generic refusals.",
    "Reads run automatically. Writes/sends/posts/pays/deletes stop at an approval card; owner tap only.",
    "Raw secrets never in chat, routines, or logs. Secure Vault / official OAuth grants only.",
    "Every run saves a task first, then reports proof: status, title/URL, screenshot or read-back. Queued is not done.",
    "Do not touch models or their source. Additive only; regression-test chat/login after any app change."
  ],
  "version": "1.0.0"
} as const;
export async function GET() {
  return Response.json({ ok: true, marker: "AGENT-ROUTINES-1", count: MANIFEST.routines.length, ...MANIFEST });
}
