import type { Metadata } from "next";
import SeoPage, { seoMeta } from "@/components/seo-page";
import { SITE } from "@/lib/branding";
export const metadata: Metadata = seoMeta("/pricing",["Pricing","Pricing for Anthony Uncensored: 10 free chats and 5 free images a day, then $15/month unlimited. No trial, no card to start."],["Pricing","FreeChat Uncensored pricing: 10 free chats and 5 free images a day for your team workstation, then $15/month unlimited. No trial, no card to start."]);
export default function PricingPage(){
  const free=SITE.isFreechat;
  return <SeoPage title={free?"Pricing":"Pricing"} intro={free?"FreeChat Uncensored pricing: 10 free chats and 5 free images a day for your team workstation, then $15/month unlimited. No trial, no card to start.":"Pricing for Anthony Uncensored: 10 free chats and 5 free images a day, then $15/month unlimited. No trial, no card to start."} sections={[{h:"Free — $0",p:"10 chats and 5 images every day, reset daily. Create an account and start immediately; no trial clock and no card upfront."},
{h:"Pro — $15/month",p:"Unlimited chats and images, connectors, MCP tools, agent browser, terminal, feed, notifications and Remote pairing. Cancel anytime; you keep Pro until the end of the paid period."},
{h:"Honest limits",p:"Free limits are enforced per account/browser. Some third-party connectors and models need your own provider login or key, and availability is shown in the app before you connect."}]} />;
}
