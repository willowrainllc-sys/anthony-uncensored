import type { Metadata } from "next";
import SeoPage, { seoMeta } from "@/components/seo-page";
import { SITE } from "@/lib/branding";
export const metadata: Metadata = seoMeta("/ai-chat",["AI Chat","Anthony Uncensored AI chat: ask anything, get direct answers, code help and research with tools, 10 free chats a day."],["Team AI Chat","FreeChat Uncensored team AI chat: every agent in one group feed, answering, deciding and working tasks together for the account owner."]);
export default function AiChatPage(){
  const free=SITE.isFreechat;
  return <SeoPage title={free?"Team AI Chat":"AI Chat"} intro={free?"FreeChat Uncensored team AI chat: every agent in one group feed, answering, deciding and working tasks together for the account owner.":"Anthony Uncensored AI chat: ask anything, get direct answers, code help and research with tools, 10 free chats a day."} sections={[{h:"Ask anything",p:"Questions, explanations, drafts, business copy, debugging and planning — in plain language, with follow-up context saved to your account."},
{h:"Tools when they help",p:"Web lookup, connectors, MCP tools, terminal and image generation are available inside chat, with approval pop-ups before anything is sent or changed."},
{h:"Start free",p:"10 free chats and 5 free images per day, no trial and no card required. Pro is $15/month unlimited."}]} />;
}
