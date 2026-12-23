import "server-only";
import { planExtensionCommands } from "./playwright-plan";
import {
  devicesForOwner, queueCommand,
  type RemoteCommand,
} from "./remote-relay";

export { EXTENSION_TOOLS, planExtensionCommands } from "./playwright-plan";

/**
 * Playwright tools -> paired Remote-extension bridge.
 *
 * Real Chromium, JS, logged-in session: the browser_* tools are mapped
 * onto the existing companion relay (remote-relay.ts + extension
 * background.js), so no new pairing flow is needed — the user pairs the
 * extension once at /remote and Playwright tools run in that Chrome.
 *
 * Gated OFF by default (PLAYWRIGHT_BRIDGE=extension) because the relay
 * store is in-memory per server instance: the chat function that queues
 * a command and the function the extension long-polls may be different
 * Vercel instances, in which case the command never arrives and this
 * times out. Flip it on once the relay has durable storage
 * (remote_devices / remote_commands tables), or accept warm-instance
 * behaviour. Until then the built-in browser / hosted endpoint carry
 * Playwright, and this module is exercised by unit tests only.
 *
 * Extension primitives available: ping, open_url, get_tabs,
 * get_page_text, click (CSS selector), type (CSS selector), screenshot.
 * There is no accessibility-tree snapshot, so browser_snapshot returns
 * page text + tabs rather than Playwright's ref-based snapshot.
 */

export function extensionBridgeEnabled(): boolean {
  return process.env.PLAYWRIGHT_BRIDGE === "extension";
}

/** An online (seen <45s ago) paired extension for this owner, if any. */
export function onlineExtension(ownerKey: string): { id: string; name: string } | null {
  const device = devicesForOwner(ownerKey).find(
    (d) => d.kind === "extension" && Date.now() - new Date(d.lastSeen).getTime() < 45_000,
  );
  return device ? { id: device.id, name: device.name } : null;
}

async function waitForAck(command: RemoteCommand, timeoutMs: number): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (command.status === "done") return command.result ?? "";
    if (command.status === "error") throw new Error(command.result || "Extension command failed.");
    if (Date.now() >= deadline) {
      throw new Error(
        "The paired extension did not answer in time. It may be offline, or the relay " +
        "instance holding the queue restarted (in-memory relay). Check /remote shows it online.",
      );
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

export async function callExtensionBrowserTool(
  ownerKey: string,
  tool: string,
  args: Record<string, unknown>,
  timeoutMs = 25_000,
): Promise<unknown> {
  const device = onlineExtension(ownerKey);
  if (!device) {
    throw new Error(
      "No paired browser extension is online. Pair it at /remote, or use the built-in browser.",
    );
  }
  const steps: { type: string; result: string }[] = [];
  for (const step of planExtensionCommands(tool, args)) {
    const command = queueCommand(ownerKey, device.id, step.type, step.args);
    if (!command) throw new Error("Paired device disappeared — re-pair at /remote.");
    const result = await waitForAck(command, timeoutMs);
    steps.push({
      type: step.type,
      // Screenshots are data URLs; keep them whole, cap text steps.
      result: step.type === "screenshot" ? result : result.slice(0, 12_000),
    });
  }
  return { via: "remote-extension", device: device.name, tool, steps };
}
