import type { Metadata } from "next";
import { SITE } from "@/lib/branding";
import { SettingsClone } from "@/components/settings-clone";
export const metadata: Metadata = { title: `Settings · ${SITE.name}`, description: `General, browser, connectors, wallet, secure credentials, permissions, messaging, devices, data, help and legal in ${SITE.name}.`, alternates: { canonical: "/settings" } };
export default function SettingsPage(){ return <div className="min-h-dvh bg-black"><SettingsClone brand={SITE.name}/></div>; }
