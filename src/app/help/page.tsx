import type { Metadata } from "next";
import SeoPage, { seoMeta } from "@/components/seo-page";
import { SITE } from "@/lib/branding";
export const metadata: Metadata = seoMeta("/help",["Help & FAQ","Help for Anthony Uncensored: getting started, free limits, Pro billing, connectors, image generation and account support."],["Help & FAQ","Help for FreeChat Uncensored: team workstation setup, free limits, Pro billing, connectors, tasks, schedules and account support."]);
export default function HelpPage(){
  const free=SITE.isFreechat;
  return <SeoPage title={free?"Help & FAQ":"Help & FAQ"} intro={free?"Help for FreeChat Uncensored: team workstation setup, free limits, Pro billing, connectors, tasks, schedules and account support.":"Help for Anthony Uncensored: getting started, free limits, Pro billing, connectors, image generation and account support."} sections={[{h:"Getting started",p:"Create an account, pick your avatar, and send your first message. Ask for writing, code, research, an image, or a web lookup — the agent picks the right tool and shows its work."},
{h:"Free limits and Pro",p:"Free accounts get 10 chats and 5 images per day with no trial and no card required. Pro is $15/month unlimited and can be cancelled anytime from billing."},
{h:"Connectors and approvals",p:"Connectors only act after you grant access with the provider. Write actions ask for approval first, and you can disconnect a connector at any time."},
{h:"Support",p:"Use the contact page for account, billing or privacy help. Never send passwords, card numbers or verification codes by email."}]} />;
}
