import "server-only";
import { cookies } from "next/headers";
import { AI_PROVIDERS, findAiProvider, providerVaultId, PROVIDER_COOKIE } from "./ai-providers";
import { getConnectorKey, readVault, removeConnector, saveConnectorKey } from "./connectors-vault";

/**
 * Provider keys live in the same AES-256-GCM httpOnly vault as connector
 * keys, as JSON {key, model, baseUrl?, label?} so custom providers and
 * per-user model overrides persist without a DB table. Plaintext keys
 * never leave the server.
 */
export interface StoredProvider {
  key: string;
  model: string;
  baseUrl?: string;
  label?: string;
}

export async function getStoredProvider(id: string): Promise<StoredProvider | null> {
  const raw = await getConnectorKey(providerVaultId(id));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredProvider;
    return parsed.key ? parsed : null;
  } catch {
    return { key: raw, model: findAiProvider(id)?.defaultModel ?? "" };
  }
}

export async function saveStoredProvider(id: string, stored: StoredProvider, verified: boolean) {
  await saveConnectorKey(providerVaultId(id), JSON.stringify(stored), verified);
}

export async function removeStoredProvider(id: string) {
  await removeConnector(providerVaultId(id));
}

/** Live test: GET /models with the key. 200 = key accepted by provider. */
export async function testProvider(baseUrl: string, apiKey: string): Promise<{ verified: boolean; note: string }> {
  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) return { verified: true, note: "Key verified — provider accepted it." };
    return { verified: false, note: `Provider returned ${res.status}. Check the key${res.status === 404 ? " and base URL" : ""}.` };
  } catch {
    return { verified: false, note: "Could not reach the provider to test." };
  }
}

export interface ProviderStatus {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
  keyUrl: string;
  note?: string;
  custom: boolean;
  connected: boolean;
  verified: boolean;
  active: boolean;
}

export async function listProviderStatus(): Promise<{ providers: ProviderStatus[]; activeId: string | null }> {
  const vault = await readVault();
  const activeId = (await cookies()).get(PROVIDER_COOKIE)?.value || null;
  const providers: ProviderStatus[] = AI_PROVIDERS.map((p) => {
    const entry = vault[providerVaultId(p.id)];
    return {
      id: p.id, label: p.label, baseUrl: p.baseUrl, model: p.defaultModel, keyUrl: p.keyUrl, note: p.note,
      custom: false, connected: Boolean(entry), verified: Boolean(entry?.verified),
      active: activeId === p.id,
    };
  });
  // Fill saved model overrides + custom providers from the vault.
  for (const [vaultId, entry] of Object.entries(vault)) {
    if (!vaultId.startsWith("provider:")) continue;
    const id = vaultId.slice("provider:".length);
    const stored = await getStoredProvider(id);
    if (!stored) continue;
    const existing = providers.find((p) => p.id === id);
    if (existing) {
      existing.model = stored.model || existing.model;
      if (stored.baseUrl) existing.baseUrl = stored.baseUrl;
    } else {
      providers.push({
        id, label: stored.label || id, baseUrl: stored.baseUrl || "", model: stored.model,
        keyUrl: "", custom: true, connected: true, verified: entry.verified,
        active: activeId === id,
      });
    }
  }
  return { providers, activeId };
}

/** The chat target for the user's selected provider, or null for default routing. */
export async function selectedProviderTarget(): Promise<{ baseUrl: string; apiKey: string; model: string; label: string } | null> {
  const activeId = (await cookies()).get(PROVIDER_COOKIE)?.value;
  if (!activeId) return null;
  const stored = await getStoredProvider(activeId);
  if (!stored) return null;
  const def = findAiProvider(activeId);
  const baseUrl = stored.baseUrl || def?.baseUrl;
  if (!baseUrl) return null;
  return {
    baseUrl,
    apiKey: stored.key,
    model: stored.model || def?.defaultModel || "",
    label: `${stored.label || def?.label || activeId} · ${stored.model || def?.defaultModel || ""}`,
  };
}
