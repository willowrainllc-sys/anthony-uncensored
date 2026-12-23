/**
 * Pure Playwright-tool -> Remote-extension command planning.
 * No server-only / relay imports so unit tests can import it directly;
 * playwright-bridge.ts executes the plan against the relay.
 */
import type { McpTool } from "./mcp-core";
import type { RemoteCommandType } from "./remote-relay";

export const EXTENSION_TOOLS: McpTool[] = [
  {
    name: "browser_navigate",
    description: "Open a URL in the paired Chrome (real browser, logged-in) and return its page text.",
    readOnly: false, // opens a tab in the user's browser — approval
    inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
  },
  {
    name: "browser_snapshot",
    description: "Page text of the active tab in the paired Chrome, plus the tab list.",
    readOnly: true,
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "browser_click",
    description: "Click an element in the paired Chrome by CSS selector. Write — needs approval.",
    readOnly: false,
    inputSchema: {
      type: "object",
      properties: { selector: { type: "string" } },
      required: ["selector"],
    },
  },
  {
    name: "browser_type",
    description: "Type text into an element in the paired Chrome by CSS selector. Write — needs approval.",
    readOnly: false,
    inputSchema: {
      type: "object",
      properties: { selector: { type: "string" }, text: { type: "string" } },
      required: ["selector", "text"],
    },
  },
  {
    name: "browser_take_screenshot",
    description: "Screenshot the visible tab of the paired Chrome (PNG data URL).",
    readOnly: true,
    inputSchema: { type: "object", properties: {} },
  },
];

/** Pure mapping browser_* tool -> relay command sequence (unit-tested). */
export function planExtensionCommands(
  tool: string,
  args: Record<string, unknown>,
): { type: RemoteCommandType; args: Record<string, unknown> }[] {
  switch (tool) {
    case "browser_navigate": {
      const url = String(args.url ?? "").trim();
      if (!/^https?:\/\//.test(url)) throw new Error("browser_navigate needs an http(s) url.");
      return [
        { type: "open_url", args: { url, active: true } },
        { type: "get_page_text", args: {} },
      ];
    }
    case "browser_snapshot":
      return [
        { type: "get_tabs", args: {} },
        { type: "get_page_text", args: {} },
      ];
    case "browser_click": {
      const selector = String(args.selector ?? "").trim();
      if (!selector) {
        throw new Error(
          "Extension browser_click needs a CSS selector (e.g. {\"selector\":\"a.next\"}). " +
          "Link-text clicking is the built-in browser / hosted Playwright endpoint.",
        );
      }
      return [
        { type: "click", args: { selector } },
        { type: "get_page_text", args: {} },
      ];
    }
    case "browser_type": {
      const selector = String(args.selector ?? "").trim();
      if (!selector) throw new Error("Extension browser_type needs a CSS selector.");
      return [
        { type: "type", args: { selector, text: String(args.text ?? "") } },
        { type: "get_page_text", args: {} },
      ];
    }
    case "browser_take_screenshot":
      return [{ type: "screenshot", args: {} }];
    default:
      throw new Error(
        `Unknown browser tool "${tool}". Available: ${EXTENSION_TOOLS.map((t) => t.name).join(", ")}`,
      );
  }
}

