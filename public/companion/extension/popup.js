const statusEl = document.getElementById("status");
const serverEl = document.getElementById("server");

function show(text) { statusEl.textContent = text; }

async function refresh() {
  const res = await chrome.runtime.sendMessage({ type: "status" });
  if (res?.paired) {
    serverEl.value = res.server;
    document.body.style.background = res.server.includes("freechat") ? "#0a0a0a" : "#0b1220";
    show(`Paired as ${res.name || "Chrome extension"} with ${res.server.replace("https://", "")}.\nCommands you queue at /remote run in this browser.`);
  } else {
    show("Not paired yet.");
  }
}

document.getElementById("pair").addEventListener("click", async () => {
  const code = document.getElementById("code").value.trim().toUpperCase();
  if (!code) { show("Enter the pairing code from /remote."); return; }
  show("Pairing…");
  const res = await chrome.runtime.sendMessage({ type: "pair", server: serverEl.value, code });
  show(res?.ok ? `Paired as ${res.name}. You can close this popup.` : `Pairing failed: ${res?.error || "unknown error"}`);
  await refresh();
});

document.getElementById("disconnect").addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "disconnect" });
  show("Disconnected. Revoke the device at /remote too.");
  await refresh();
});

void refresh();
