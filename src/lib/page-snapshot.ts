/**
 * Pure HTML -> snapshot parsing for the built-in browser.
 * No server-only / Next imports so unit tests can import it directly.
 */

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ");
const stripTags = (s: string) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

export interface PageSnapshot {
  url: string; status: number; title: string; text: string;
  links: { index: number; text: string; href: string }[];
  forms: { index: number; action: string; method: string; fields: string[] }[];
}

export function snapshotHtml(finalUrl: string, status: number, html: string): PageSnapshot {
  const title = stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const links: PageSnapshot["links"] = [];
  for (const m of body.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const href = new URL(decode(m[1]), finalUrl);
      if (href.protocol !== "https:" && href.protocol !== "http:") continue;
      links.push({ index: links.length, text: stripTags(m[2]).slice(0, 120), href: href.toString() });
      if (links.length >= 400) break;
    } catch { /* skip bad href */ }
  }
  const forms: PageSnapshot["forms"] = [];
  for (const m of body.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)) {
    const attrs = m[1];
    const action = attrs.match(/action\s*=\s*["']([^"']*)["']/i)?.[1] ?? "";
    const method = (attrs.match(/method\s*=\s*["']([^"']*)["']/i)?.[1] ?? "get").toLowerCase();
    const fields = [...m[2].matchAll(/<(?:input|textarea|select)\b[^>]*name\s*=\s*["']([^"']+)["']/gi)].map((f) => f[1]);
    let actionUrl = finalUrl;
    try { actionUrl = new URL(decode(action) || finalUrl, finalUrl).toString(); } catch { /* keep */ }
    forms.push({ index: forms.length, action: actionUrl, method, fields });
    if (forms.length >= 10) break;
  }
  return { url: finalUrl, status, title, text: stripTags(body).slice(0, 6000), links, forms };
}

