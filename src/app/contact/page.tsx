import type { Metadata } from "next";
const name = process.env.NEXT_PUBLIC_SITE_NAME || "Anthony Uncensored";
export const metadata: Metadata = { title: `Contact · ${name}`, description: `Contact ${name} support.` };
export default function ContactPage() {
  return (<main style={{maxWidth:760,margin:"0 auto",padding:"48px 24px",lineHeight:1.65}}>
    <h1>Contact {name}</h1>
    <p>For support, account help, privacy requests, billing questions, or to report abuse, email us:</p>
    <p><a href="mailto:willow.rain.llc@gmail.com">willow.rain.llc@gmail.com</a></p>
    <p>Please include the email address on your account and a short description of the issue. Never send passwords, payment card numbers, or verification codes by email.</p>
    <p><a href="/about">About</a> · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms</a></p>
  </main>);
}
