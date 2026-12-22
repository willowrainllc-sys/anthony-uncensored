import { SITE } from "./branding";

interface EmailInput {
  to: string;
  subject: string;
  heading: string;
  body: string;
  url?: string;
  action?: string;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildHtml({ heading, body, url, action }: EmailInput) {
  const button =
    url && action
      ? `<a href="${url}" style="display:inline-block;background:${SITE.isFreechat ? "#a3e635;color:#0a0a0a" : "#111;color:#fff"};padding:12px 20px;border-radius:8px;text-decoration:none">${escapeHtml(action)}</a>
         <p style="color:#888;font-size:12px;margin-top:24px">Or paste this link into your browser:<br/>${url}</p>`
      : "";

  return `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;padding:32px">
      <h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(heading)}</h1>
      <p style="color:#444;line-height:1.5;margin:0 0 24px">${escapeHtml(body)}</p>
      ${button}
    <p style="color:#888;font-size:12px;margin-top:32px">${SITE.name} · ${SITE.tagline}</p></div>
  `;
}

/**
 * Sends transactional mail through Resend when RESEND_API_KEY is set. Without
 * a key the message is logged instead, so local development never throws.
 */
export async function sendEmail(input: EmailInput) {
  const html = buildHtml(input);

  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey) {
    const from = process.env.EMAIL_FROM || "onboarding@resend.dev";
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: input.to,
        subject: input.subject,
        html,
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      console.error("[email] Resend rejected the message", detail);
      throw new Error(`Email delivery failed: ${detail}`);
    }
    return;
  }

  console.warn(
    `[email:console] RESEND_API_KEY is not set; email to ${input.to} was not delivered. Subject: ${input.subject}`,
  );
}

/**
 * Confirms a new account by email. Never throws: a failure here must not break
 * sign-up, so it is logged and swallowed.
 */
export async function sendWelcomeEmail({
  to,
  name,
  appName,
  appUrl,
}: {
  to: string;
  name?: string | null;
  appName: string;
  appUrl: string;
}) {
  const greeting = name?.trim() ? `Hi ${name.trim()},` : "Hi,";
  try {
    await sendEmail({
      to,
      subject: `Welcome to ${appName}`,
      heading: `Welcome to ${appName}`,
      body: `${greeting} your account was created successfully. You can sign in any time and your chats will be waiting for you.`,
      url: appUrl,
      action: "Open the app",
    });
  } catch (error) {
    console.error("[email] welcome message failed", (error as Error).message);
  }
}
