// Gives the site's own frame the journal code. The CoinGlass page cannot read it.
(() => {
  const SITE = "https://kripto-takip-sable.vercel.app";
  // Read once: after an update the old tab can no longer ask for it.
  const { version, key } = chrome.runtime.getManifest();
  const code = chrome.storage.local.get("code").then(async (saved) => {
    if (saved.code) return saved.code;
    // A random name for this person's journal. It is not linked to CoinGlass or Binance.
    const fresh = crypto.randomUUID();
    await chrome.storage.local.set({ code: fresh });
    return fresh;
  });
  window.addEventListener("message", async (e) => {
    if (e.origin !== SITE || e.data?.type !== "ready") return;
    e.source.postMessage({ type: "code", code: await code, version, store: !key }, SITE);
  });
})();
