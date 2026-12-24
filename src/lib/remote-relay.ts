import "server-only";
import crypto from "crypto";

/**
 * Remote companion relay: pairing codes -> device tokens -> command queue.
 * The browser extension / desktop companion long-polls for commands the
 * signed-in owner queues from /remote, executes them locally, and acks
 * results back. Only the paired owner can queue; only the device token
 * can poll/ack. Codes are one-time, hashed, 10-minute expiry.
 *
 * Store is in-memory per server instance (serverless): pairing/control
 * works while the instance is warm. Durable multi-instance storage needs
 * a DB table (see public/companion/README.md) — labelled honestly in UI.
 */
export type RemoteCommandType =
  | "ping" | "open_url" | "navigate" | "get_tabs" | "get_page_text"
  | "snapshot" | "extract" | "find" | "click" | "type" | "fill"
  | "scroll" | "copy" | "screenshot" | "shell";

export const REMOTE_COMMANDS: readonly RemoteCommandType[] = [
  "ping", "open_url", "navigate", "get_tabs", "get_page_text", "snapshot",
  "extract", "find", "click", "type", "fill", "scroll", "copy", "screenshot", "shell",
];

export interface RemoteCommand {
  id: string;
  type: RemoteCommandType;
  args: Record<string, unknown>;
  queuedAt: string;
  status: "queued" | "sent" | "done" | "error";
  result?: string;
  finishedAt?: string;
}

export interface RemoteDevice {
  id: string;
  ownerKey: string;
  name: string;
  kind: "extension" | "companion";
  tokenHash: string;
  pairedAt: string;
  lastSeen: string;
  commands: RemoteCommand[];
}

interface PairCode { ownerKey: string; expiresAt: number }

interface RelayStore {
  codes: Map<string, PairCode>;
  devices: Map<string, RemoteDevice>;
}

const store: RelayStore = ((globalThis as Record<string, unknown>).__auRemoteRelay as RelayStore) ?? {
  codes: new Map(), devices: new Map(),
};
(globalThis as Record<string, unknown>).__auRemoteRelay = store;

const hash = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function createPairCode(ownerKey: string): { code: string; expiresAt: string } {
  const code = Array.from(crypto.randomBytes(8))
    .map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
  const expiresAt = Date.now() + 10 * 60 * 1000;
  store.codes.set(hash(code), { ownerKey, expiresAt });
  return { code, expiresAt: new Date(expiresAt).toISOString() };
}

export function claimPairCode(
  code: string, name: string, kind: "extension" | "companion",
): { device: RemoteDevice; token: string } | null {
  const key = hash(code.trim().toUpperCase());
  const entry = store.codes.get(key);
  if (!entry || entry.expiresAt < Date.now()) {
    store.codes.delete(key);
    return null;
  }
  store.codes.delete(key); // one-time
  const token = crypto.randomBytes(32).toString("base64url");
  const device: RemoteDevice = {
    id: crypto.randomUUID(),
    ownerKey: entry.ownerKey,
    name: name.slice(0, 60) || (kind === "extension" ? "Browser extension" : "Desktop companion"),
    kind,
    tokenHash: hash(token),
    pairedAt: new Date().toISOString(),
    lastSeen: new Date().toISOString(),
    commands: [],
  };
  store.devices.set(device.id, device);
  return { device, token };
}

export function deviceByToken(token: string): RemoteDevice | null {
  if (!token) return null;
  const tokenHash = hash(token);
  for (const device of store.devices.values()) {
    if (crypto.timingSafeEqual(Buffer.from(device.tokenHash), Buffer.from(tokenHash))) return device;
  }
  return null;
}

export function devicesForOwner(ownerKey: string): RemoteDevice[] {
  return [...store.devices.values()].filter((d) => d.ownerKey === ownerKey);
}

export function queueCommand(
  ownerKey: string, deviceId: string, type: RemoteCommandType, args: Record<string, unknown>,
): RemoteCommand | null {
  const device = store.devices.get(deviceId);
  if (!device || device.ownerKey !== ownerKey) return null;
  const command: RemoteCommand = {
    id: crypto.randomUUID(), type, args,
    queuedAt: new Date().toISOString(), status: "queued",
  };
  device.commands = [...device.commands.slice(-19), command];
  return command;
}

export function revokeDevice(ownerKey: string, deviceId: string): boolean {
  const device = store.devices.get(deviceId);
  if (!device || device.ownerKey !== ownerKey) return false;
  store.devices.delete(deviceId);
  return true;
}

export function publicDevice(device: RemoteDevice) {
  const online = Date.now() - new Date(device.lastSeen).getTime() < 45_000;
  return {
    id: device.id, name: device.name, kind: device.kind,
    pairedAt: device.pairedAt, lastSeen: device.lastSeen,
    status: online ? "online" : "offline",
    commands: device.commands.slice(-10).map((c) => ({
      id: c.id, type: c.type, args: c.args, queuedAt: c.queuedAt,
      status: c.status,
      // Screenshots can be large data URLs; pass through capped.
      result: c.result ? c.result.slice(0, 1_000_000) : undefined,
      finishedAt: c.finishedAt,
    })),
  };
}
