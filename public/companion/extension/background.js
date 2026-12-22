// Anthony / FreeChat Companion — pairs this browser with your account and
// executes commands you queue from /remote (ping, open_url, get_tabs,
// get_page_text, click, type, screenshot). Nothing runs until you pair
// with a one-time code from your signed-in account; revoke anytime at
// /remote or Disconnect in the popup. Shell commands are never run here.
const DEFAULT_SERVER = "https://anthonyuncensored.com";
let polling = false;

async function config() {
  const stored = await chrome.storage.local.get(["server", "token", "deviceId", "name"]);
  return { server: stored.server || DEFAULT_SERVER, token: stored.token || "", deviceId: stored.deviceId || "", name: stored.name || "" };
}

async function api(server, body, token) {
  const res = await fetch(`${server}/api/remote`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Server returned ${res.status}`);
  return data;
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function runCommand(command) {
  const args = command.args || {};
  switch (command.type) {
    case "ping":
      return `pong from ${navigator.userAgent} at ${new Date().toISOString()}`;
    case "open_url": {
      const tab = await chrome.tabs.create({ url: String(args.url), active: args.active !== false });
      return `Opened ${args.url} in tab ${tab.id}`;
    }
    case "get_tabs": {
      const tabs = await chrome.tabs.query({});
      return tabs.map((t) => `${t.active ? "* " : ""}${t.title || ""} — ${t.url || ""}`).join("\n").slice(0, 8000);
    }
    case "get_page_text": {
      const tab = args.tabId ? await chrome.tabs.get(Number(args.tabId)) : await activeTab();
      if (!tab?.id) throw new Error("No active tab.");
      const [injected] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => document.body?.innerText?.slice(0, 12000) || "",
      });
      return injected?.result || "";
    }
    case "click":
    case "type": {
      const tab = await activeTab();
      if (!tab?.id) throw new Error("No active tab.");
      const [injected] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [String(args.selector || ""), command.type, String(args.text || "")],
        func: (selector, action, text) => {
          const el = document.querySelector(selector);
          if (!el) return `No element matches ${selector}`;
          el.scrollIntoView({ block: "center" });
          if (action === "click") { el.click(); return `Clicked ${selector}`; }
          el.focus();
          if ("value" in el) {
            el.value = text;
            el.dispatchEvent(new Event("input", { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
          } else {
            document.execCommand("insertText", false, text);
          }
          return `Typed into ${selector}`;
        },
      });
      return injected?.result || "";
    }
    case "screenshot": {
      const dataUrl = await chrome.tabs.captureVisibleTab(undefined, { format: "png" });
      return dataUrl;
    }
    default:
      throw new Error(`Unsupported command in extension: ${command.type}`);
  }
}

async function pollLoop() {
  if (polling) return;
  polling = true;
  try {
    for (;;) {
      const { server, token } = await config();
      if (!token) break;
      try {
        const data = await api(server, { action: "poll", wait: 20000 }, token);
        for (const command of data.commands || []) {
          let ok = true; let result = "";
          try { result = await runCommand(command); }
          catch (error) { ok = false; result = String(error?.message || error); }
          await api(server, { action: "ack", commandId: command.id, ok, result: String(result).slice(0, 900000) }, token)
            .catch(() => {});
        }
      } catch (error) {
        // Revoked/invalid token: stop until re-paired. Network: back off.
        if (/invalid or revoked/i.test(String(error?.message))) {
          await chrome.storage.local.remove(["token", "deviceId"]);
          break;
        }
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  } finally {
    polling = false;
  }
}

chrome.runtime.onInstalled.addListener(() => { chrome.alarms.create("companion-poll", { periodInMinutes: 1 }); void pollLoop(); });
chrome.runtime.onStartup.addListener(() => { void pollLoop(); });
chrome.alarms.onAlarm.addListener(() => { void pollLoop(); });

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === "pair") {
        const server = message.server || DEFAULT_SERVER;
        const data = await api(server, {
          action: "claim", code: message.code, kind: "extension",
          name: message.name || "Chrome extension",
        });
        await chrome.storage.local.set({ server, token: data.token, deviceId: data.deviceId, name: data.name });
        void pollLoop();
        sendResponse({ ok: true, name: data.name });
      } else if (message.type === "disconnect") {
        await chrome.storage.local.remove(["token", "deviceId", "name"]);
        sendResponse({ ok: true });
      } else if (message.type === "status") {
        const cfg = await config();
        sendResponse({ ok: true, paired: Boolean(cfg.token), server: cfg.server, name: cfg.name });
      } else {
        sendResponse({ ok: false, error: "Unknown message." });
      }
    } catch (error) {
      sendResponse({ ok: false, error: String(error?.message || error) });
    }
  })();
  return true;
});
