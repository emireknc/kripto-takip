// Shows the Kripto Takip panel next to the CoinGlass chart and hands it what reader.js found.
(async () => {
  const SITE = "https://kripto-takip-sable.vercel.app";
  // Read once: after an update the old tab can no longer ask for it.
  const { version, key } = chrome.runtime.getManifest();
  const saved = await chrome.storage.local.get(["code", "closed"]);
  const remember = (closed) => {
    try {
      chrome.storage.local.set({ closed }).catch(() => {});
    } catch {
      // The extension was updated or removed while this tab was open.
    }
  };
  // A random name for this person's journal. It is not linked to CoinGlass or Binance.
  const code = saved.code ?? crypto.randomUUID();
  if (!saved.code) await chrome.storage.local.set({ code });
  let closed = saved.closed === true;
  let asked = false;
  let state = { status: "off" };
  let shown = "";
  let frame = null;
  let ready = false;
  let slow;

  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      .open, .box { position: fixed; right: 12px; z-index: 2147483000; font: 600 13px system-ui, sans-serif; color: #dde3ec; }
      .open { bottom: 44px; min-height: 40px; padding: 0 14px; border: 1px solid #6ea8fe; border-radius: 8px; background: #151b26; cursor: pointer; }
      .box { bottom: 44px; width: min(400px, calc(100vw - 24px)); height: min(720px, calc(100vh - 110px)); display: flex; flex-direction: column;
        border: 1px solid #2a3344; border-radius: 10px; overflow: hidden; background: #0c1017; box-shadow: 0 12px 40px #000a; }
      .bar { display: flex; align-items: center; justify-content: space-between; padding-left: 12px; background: #151b26; }
      .bar button { width: 40px; height: 40px; border: 0; background: none; color: inherit; font-size: 16px; cursor: pointer; }
      button:focus-visible { outline: 2px solid #6ea8fe; outline-offset: -2px; }
      .note { padding: 14px; font-weight: 400; line-height: 1.5; }
      .note a { color: #6ea8fe; }
      iframe { flex: 1; border: 0; width: 100%; }
      [hidden] { display: none !important; }
    </style>
    <button class="open" hidden>Kripto Takip</button>
    <section class="box" aria-label="Kripto Takip" hidden>
      <div class="bar"><span>Kripto Takip</span><button aria-label="Paneli kapat">✕</button></div>
      <div class="note" role="status" hidden></div>
    </section>`;
  const button = root.querySelector(".open");
  const box = root.querySelector(".box");
  const note = root.querySelector(".note");
  const NOTES = {
    off: `Eklenti kurulu ve çalışıyor. Çizimlerini okuyabilmesi için yeni grafiği aç: <a href="https://www.coinglass.com/legend">CoinGlass Legend</a>`,
    loading: "Panel yükleniyor…",
    slow: `Panel açılamadı. İnternetini kontrol et. Reklam engelleyici açıksa CoinGlass için kapatıp sayfayı yenile. Site açılıyor mu, buradan bakabilirsin: <a href="${SITE}" target="_blank" rel="noopener">Kripto Takip</a>`,
  };
  const say = (key) => {
    note.hidden = !key;
    note.innerHTML = key ? NOTES[key] : "";
  };

  const send = () =>
    frame?.contentWindow?.postMessage(
      { type: "state", version, store: !key, code, ...state },
      SITE,
    );

  function draw() {
    // The page may rebuild itself and drop what it does not know.
    if (!host.isConnected) document.documentElement.append(host);
    // On other CoinGlass pages the button shows that the extension is installed.
    const off = state.status === "off";
    // Opens by itself for a position box, unless the visitor closed it.
    // An open panel stays while the chart cannot be read, so typed values survive and the reason is shown.
    const blind = state.status === "loading" || state.status === "unreadable";
    const open = asked || (!closed && (!!state.position || (blind && !box.hidden)));
    button.hidden = open;
    box.hidden = !open;
    box.style.height = off ? "auto" : "";
    if (off) say("off");
    if (open && !off && !frame) {
      ready = false;
      say("loading");
      clearTimeout(slow);
      slow = setTimeout(() => !ready && frame && say("slow"), 20_000);
      frame = document.createElement("iframe");
      frame.title = "Kripto Takip risk paneli";
      frame.src = `${SITE}/eklenti/panel`;
      box.append(frame);
    }
    if ((!open || off) && frame) {
      // Closed means off: nothing keeps running or receiving data.
      clearTimeout(slow);
      frame.remove();
      frame = null;
    }
  }

  button.addEventListener("click", () => {
    asked = true;
    closed = false;
    remember(closed);
    draw();
  });
  root.querySelector(".bar button").addEventListener("click", () => {
    asked = false;
    closed = true;
    remember(closed);
    draw();
  });

  window.addEventListener("message", (e) => {
    if (e.source === window && e.origin === location.origin && e.data?.source === "kripto-takip") {
      const next = JSON.stringify(e.data.state);
      if (next === shown && host.isConnected) return;
      shown = next;
      state = e.data.state;
      draw();
      send();
    } else if (frame && e.source === frame.contentWindow && e.origin === SITE && e.data?.type === "ready") {
      ready = true;
      say(null);
      send();
    }
  });
  draw();
})();
