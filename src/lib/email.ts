
interface EmailInput {
  to: string;
  subject: string;
  heading: string;
  body: string;
  url: string;
  action: string;
}

/**
 * No transactional provider is connected yet, so emails are written to the
 * server log. Swap the body of this function for Resend (or another provider)
 * once RESEND_API_KEY is set; the call sites stay the same.
 */
export async function sendEmail({
  to,
  subject,
  heading,
  body,
  url,
  action,
}: EmailInput) {
  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;padding:32px">
      <h1 style="font-size:20px;margin:0 0 12px">${heading}</h1>
      <p style="color:#444;line-height:1.5;margin:0 0 24px">${body}</p>
      <a href="${url}" style="display:inline-block;background:#111;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${action}</a>
      <p style="color:#888;font-size:12px;margin-top:24px">Or paste this link into your browser:<br/>${url}</p>
    </div>
  `;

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
        to,
        subject,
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
    `[email:console] RESEND_API_KEY is not set; email to ${to} was not delivered. Link: ${url}`,
  );
}
