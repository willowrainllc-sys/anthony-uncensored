import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const BUCKET = process.env.SUPABASE_BUCKET ?? "media";

let client: SupabaseClient | null = null;

export function getSupabaseUrl() {
  return (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
}

export function getSupabaseKey() {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    ""
  );
}

export function isStorageConfigured() {
  return Boolean(getSupabaseUrl() && getSupabaseKey());
}

function getClient() {
  if (client) return client;
  const url = getSupabaseUrl();
  const key = getSupabaseKey();
  if (!url || !key) {
    throw new Error(
      "Supabase storage isn't configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

function parseDataUrl(dataUrl: string) {
  const match = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(dataUrl);
  if (!match) return null;
  const mime = match[1] || "image/png";
  const isBase64 = Boolean(match[2]);
  const bytes = isBase64
    ? Buffer.from(match[3], "base64")
    : Buffer.from(decodeURIComponent(match[3]), "utf8");
  return { mime, bytes };
}

export function extensionFor(mime: string) {
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("gif")) return "gif";
  if (mime.includes("mp4")) return "mp4";
  if (mime.includes("webm")) return "webm";
  return "png";
}

/**
 * Uploads an inline data URL to Supabase Storage and returns a public URL.
 * When storage isn't configured the original value is returned unchanged, so
 * generation keeps working before the bucket exists.
 */
export async function persistMedia(
  dataUrl: string,
  folder: "images" | "videos" = "images",
): Promise<{ src: string; stored: boolean }> {
  if (!dataUrl.startsWith("data:") || !isStorageConfigured()) {
    return { src: dataUrl, stored: false };
  }

  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return { src: dataUrl, stored: false };

  const supabase = getClient();
  const path = `${folder}/${Date.now()}-${crypto.randomUUID()}.${extensionFor(parsed.mime)}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, parsed.bytes, {
      contentType: parsed.mime,
      cacheControl: "31536000",
      upsert: false,
    });

  if (error) {
    console.error("[storage] upload failed", error.message);
    return { src: dataUrl, stored: false };
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { src: data.publicUrl, stored: true };
}
