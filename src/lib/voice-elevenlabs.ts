import "server-only";

/**
 * ElevenLabs voice for the chat surfaces — wiring branch feat/connector-wiring.
 * Tony's order, Dec 30, 2026: ElevenLabs voices are a PRIORITY wiring item
 * across all four apps. This module serves BOTH deployments of this codebase
 * (Anthony Uncensored + FreeChat Uncensored — see branding.ts: the brand is
 * selected by NEXT_PUBLIC_SITE_NAME; the voice lane is shared, the persona
 * label follows the brand).
 *
 * HOUSE FACTS (proof record, not claims):
 *  - The house ElevenLabs lane is SEATED-PROVEN in Anthony Asi's env
 *    (Dec 26, 2026 duplication run, app-side proof PASS). It is NOT yet
 *    seated or proven in THIS app — this module is SPEC until
 *    ELEVENLABS_API_KEY is seated here via the Secure Vault flow and a
 *    proof call lands from this deployment.
 *  - Credential env NAME only: ELEVENLABS_API_KEY. Optional config:
 *    ELEVENLABS_VOICE_ID, ELEVENLABS_TTS_MODEL (config values, not secrets).
 *  - Audiobooks NEVER route to ElevenLabs (owner ruling, Nov 4, 2026).
 *    Conversational voice only.
 */

import { SITE } from "./branding";

const TTS_BASE = "https://api.elevenlabs.io/v1/text-to-speech";
const STT_URL = "https://api.elevenlabs.io/v1/speech-to-text";
const DEFAULT_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || "EXAVITQu4vr4xnSDxMaL";
const DEFAULT_MODEL = process.env.ELEVENLABS_TTS_MODEL || "eleven_turbo_v2_5";

export const VOICE_STATE = {
  /** Honest state for THIS app until seated + proof-called here. */
  state: "SPEC-ONLY" as const,
  envName: "ELEVENLABS_API_KEY",
  brand: SITE.brand, // 'anthony' | 'freechat' — same lane, both themes
  configured: () => Boolean(process.env.ELEVENLABS_API_KEY),
};

function requireKey(): string {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) {
    throw new Error(
      "ELEVENLABS_API_KEY is not seated in this deployment (owner setup needed — seat via the Secure Vault flow)."
    );
  }
  return key;
}

/** Text -> spoken reply audio (MP3). For chat-surface spoken replies. */
export async function speak(text: string, voiceId: string = DEFAULT_VOICE_ID): Promise<ArrayBuffer> {
  const apiKey = requireKey();
  const res = await fetch(`${TTS_BASE}/${voiceId}`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({
      text: text.slice(0, 5000),
      model_id: DEFAULT_MODEL,
      voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.35, use_speaker_boost: true },
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs TTS answered HTTP ${res.status}`);
  return res.arrayBuffer();
}

/** Audio -> text (speech input path for the chat surface). */
export async function transcribe(audio: Blob, filename = "audio.webm"): Promise<string> {
  const apiKey = requireKey();
  const form = new FormData();
  form.append("model_id", "scribe_v1");
  form.append("file", audio, filename);
  const res = await fetch(STT_URL, { method: "POST", headers: { "xi-api-key": apiKey }, body: form });
  if (!res.ok) throw new Error(`ElevenLabs STT answered HTTP ${res.status}`);
  const json: any = await res.json().catch(() => null);
  return json?.text || "";
}
