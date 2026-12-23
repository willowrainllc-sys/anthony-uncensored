import type { Metadata } from "next";
import SeoPage, { seoMeta } from "@/components/seo-page";
import { SITE } from "@/lib/branding";
export const metadata: Metadata = seoMeta("/team-workstation",["Agent Workstation","Anthony Uncensored agent workstation: connectors, MCP tools, browser, terminal, feed, tasks and notifications in one personal agent app."],["Team Workstation","FreeChat Uncensored is the team workstation: all agents in one group chat feed, with tasks, schedules, content, approvals and notifications."]);
export default function TeamWorkstationPage(){
  const free=SITE.isFreechat;
  return <SeoPage title={free?"Team Workstation":"Agent Workstation"} intro={free?"FreeChat Uncensored is the team workstation: all agents in one group chat feed, with tasks, schedules, content, approvals and notifications.":"Anthony Uncensored agent workstation: connectors, MCP tools, browser, terminal, feed, tasks and notifications in one personal agent app."} sections={[{h:"One place to work",p:"Chat, tasks, schedules, content, connectors, browser and terminal live together, so work does not scatter across tabs and tools."},
{h:"Approvals you control",p:"Pop-ups ask before sends, changes or other write actions. Routine work flows; anything sensitive waits for your tap."},
{h:"Connected to your life",p:"With your permission, connectors link email, calendar, drive, code and business tools so the agent can actually finish jobs, not just talk about them."}]} />;
}
