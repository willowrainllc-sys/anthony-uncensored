import type { Metadata } from "next";
const name = process.env.NEXT_PUBLIC_SITE_NAME || "Anthony Uncensored";
export const metadata: Metadata = { title: `About · ${name}`, description: `About ${name}: AI chat, writing, code help, image generation and a tailored feed.` };
export default function AboutPage() {
  return (<main style={{maxWidth:760,margin:"0 auto",padding:"48px 24px",lineHeight:1.65}}>
    <h1>About {name}</h1>
    <p>{name} is an AI assistant for chat, writing, coding help, image generation, connectors, a live terminal, and a tailored news feed. It is built for adults who want direct, useful answers and tools in one place.</p>
    <h2>What you can do</h2>
    <ul><li>Chat and get help with writing, explanations and code.</li><li>Create images and explore a feed tailored to your interests.</li><li>Connect your own services, use settings for location and personality, and manage your account.</li></ul>
    <h2>Free and Pro</h2>
    <p>Free accounts include 10 chats and 15 images per day. Pro is $15/month for unlimited use, with no trial and no card required to start free.</p>
    <h2>Responsible use</h2>
    <p>You must be 18 or older. Do not use the service for illegal activity, harassment, or content involving minors. AI output can be wrong — verify important information.</p>
    <p><a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms</a> · <a href="/contact">Contact</a></p>
  </main>);
}
