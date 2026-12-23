"use client";
import dynamic from "next/dynamic";
const AvatarStartup = dynamic(() => import("@/components/avatar-picker").then((m) => m.AvatarStartup), { ssr: false });
export default function AvatarStartupMount() { return <AvatarStartup />; }
