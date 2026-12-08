import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getSystemConfig } from "@/lib/system";
import { Chat } from "@/components/chat";

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    redirect("/auth/sign-in");
  }

  const { name, tagline } = getSystemConfig();
  return (
    <Chat
      name={name}
      tagline={tagline}
      user={{ name: session.user.name, email: session.user.email }}
    />
  );
}
