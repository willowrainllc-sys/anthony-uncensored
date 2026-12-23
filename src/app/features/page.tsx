import type { Metadata } from "next";
import SeoPage, { seoMeta } from "@/components/seo-page";
import { SITE } from "@/lib/branding";
export const metadata: Metadata = seoMeta("/features",["Features","Anthony Uncensored features: uncensored AI chat, code help, image generation, connectors, MCP tools, agent browser, terminal, feed and notifications."],["Features","FreeChat Uncensored features: one team group feed, agent tasks, schedules, content tools, connectors, MCP, browser, terminal and notifications."]);
export default function FeaturesPage(){
  const free=SITE.isFreechat;
  return <SeoPage title={free?"Features":"Features"} intro={free?"FreeChat Uncensored features: one team group feed, agent tasks, schedules, content tools, connectors, MCP, browser, terminal and notifications.":"Anthony Uncensored features: uncensored AI chat, code help, image generation, connectors, MCP tools, agent browser, terminal, feed and notifications."} sections={[{h:"Chat, code and images",p:"Direct answers, writing and coding help, plus image generation in the same conversation. Follow-ups keep context, so you can refine code, copy or a picture without starting over."},
{h:"Connectors, MCP and browser",p:"Connect your own services, turn on MCP tools, and let the agent browse public pages, follow links and summarize what it found — with approval before write actions."},
{h:"Feed, terminal and Remote",p:"A tailored feed, a real terminal, notifications and Remote pairing for your own Chrome when a task needs your signed-in browser."}]} />;
}
