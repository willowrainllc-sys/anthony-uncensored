import { Chat } from "@/components/chat";
import { getSystemConfig } from "@/lib/system";

export default function Home() {
  const { name, tagline } = getSystemConfig();
  return <Chat name={name} tagline={tagline} />;
}
