import type { Metadata } from "next";
import { SITE } from "@/lib/branding";

export const metadata: Metadata = {
  title: `Tutorial · ${SITE.name}`,
  description: `Learn ${SITE.name}: chat, images, feed, connectors, providers, MCP tools, terminal and billing.`,
};

/**
 * Tutorial video is config-driven: set NEXT_PUBLIC_TUTORIAL_YOUTUBE_ID
 * (or NEXT_PUBLIC_TUTORIAL_VIDEO_URL for a direct mp4) per deployment.
 * Until then an honest placeholder renders — no fake embedded video.
 */
function videoEmbed() {
  const yt = process.env.NEXT_PUBLIC_TUTORIAL_YOUTUBE_ID?.trim();
  if (yt && /^[A-Za-z0-9_-]{6,20}$/.test(yt)) {
    return (
      <div style={{ aspectRatio: "16/9", width: "100%", overflow: "hidden", borderRadius: 12 }}>
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${yt}`}
          title={`${SITE.name} tutorial video`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          style={{ width: "100%", height: "100%", border: 0 }}
        />
      </div>
    );
  }
  const mp4 = process.env.NEXT_PUBLIC_TUTORIAL_VIDEO_URL?.trim();
  if (mp4 && /^https:\/\//.test(mp4)) {
    return (
      <video controls playsInline preload="metadata" style={{ width: "100%", borderRadius: 12 }}>
        <source src={mp4} type="video/mp4" />
      </video>
    );
  }
  return (
    <div
      role="img"
      aria-label="Tutorial video coming soon"
      style={{
        aspectRatio: "16/9", width: "100%", borderRadius: 12, display: "flex",
        flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8,
        background: SITE.isFreechat ? "#111112" : "#0b1220",
        color: SITE.isFreechat ? "#a3e635" : "#93c5fd",
        border: `1px solid ${SITE.isFreechat ? "#a3e63555" : "#3b82f655"}`,
        textAlign: "center", padding: 16,
      }}
    >
      <span style={{ fontSize: 40, lineHeight: 1 }}>▶</span>
      <strong>{SITE.name} tutorial video</strong>
      <span style={{ fontSize: 13, opacity: 0.8 }}>
        Coming soon — follow the steps below in the meantime.
      </span>
    </div>
  );
}

const STEPS: { title: string; body: string; href?: string; cta?: string }[] = [
  {
    title: "1 · Chat",
    body: "Sign in, type in the box, hit send. Ask anything — writing, code, explanations. The model picker (Auto by default) chooses the best model per message; your history saves in the sidebar. Free accounts get 10 chats a day.",
    href: "/", cta: "Open chat",
  },
  {
    title: "2 · Create images",
    body: "Tap Create images (or just ask “draw …” in chat) and describe the picture. Free accounts get 5 images a day; download or edit the result right from the card.",
    href: "/", cta: "Make an image",
  },
  {
    title: "3 · Your Feed",
    body: "Open Feed from the footer or sidebar. Edit the feed signal to your interests, tap Generate, and get tailored stories with matching images and video previews, refreshed through the day.",
    href: "/feed", cta: "Open Feed",
  },
  {
    title: "4 · Connectors",
    body: "Connectors let the agent work in your apps — Gmail, GitHub, Notion, Slack and more. Tap Connect, sign in with the provider, approve permissions, and it shows Connected. Then just ask in chat, e.g. “list my GitHub repos”. Write actions always ask for your approval first.",
    href: "/connectors", cta: "Open Connectors",
  },
  {
    title: "5 · Providers (bring your own AI)",
    body: "In the sidebar hamburger, tap Provider. Pick from Alibaba Coding, Anthropic, Google, OpenAI, OpenRouter, xAI and more — or Add provider with your own endpoint. Paste your API key (stored encrypted, never shown again), Save to live-test it, then “Use for chat” routes your messages through that provider and model. Turn it off anytime to go back to the included routing.",
    href: "/", cta: "Open the sidebar",
  },
  {
    title: "6 · MCP tools",
    body: "In the sidebar hamburger, tap MCP. Global servers give the agent extra tools in every chat: Playwright and Kaggle start enabled; Neon, Context7, Rube, Firecrawl and Supabase are one power-switch away. Use the gear for endpoint/API-key settings, Test to list live agent tools, Add for your own MCP server, and delete/disconnect anytime. In chat you can also run /mcp <server> <tool> {} — write tools ask for approval first.",
    href: "/", cta: "Open the sidebar",
  },
  {
    title: "7 · Terminal",
    body: "The terminal runs real PowerShell. Try Get-Date, Get-ChildItem, or (Invoke-WebRequest https://example.com).StatusCode. Small files you create persist between commands; the first command on a cold start can take a few seconds.",
    href: "/", cta: "Open chat",
  },
  {
    title: "8 · Billing — Free and Pro",
    body: "Free: 10 chats + 5 images a day, no card, no trial. When you hit the limit an upgrade wall appears. Pro is $15/month for unlimited chats and images, cancel anytime from Billing.",
    href: "/billing", cta: "See Billing",
  },
];

export default function TutorialPage() {
  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "48px 20px", lineHeight: 1.65 }}>
      <p><a href="/">← Back to {SITE.shortName}</a></p>
      <h1>{SITE.name} Tutorial</h1>
      <p>
        Everything in {SITE.name} in a few minutes: chat, images, your tailored feed,
        connectors, your own AI providers, MCP agent tools, the live terminal, and billing.
      </p>
      {videoEmbed()}
      {STEPS.map((step) => (
        <section key={step.title}>
          <h2>{step.title}</h2>
          <p>{step.body}</p>
          {step.href && step.cta && <p><a href={step.href}>{step.cta} →</a></p>}
        </section>
      ))}
      <p>
        <a href="/about">About</a> · <a href="/privacy">Privacy Policy</a> ·{" "}
        <a href="/terms">Terms</a> · <a href="/contact">Contact</a>
      </p>
    </main>
  );
}
