// Shows Kripto Takip on the CoinGlass chart and hands it what reader.js found: a small card beside the
// pointer when a Long/Short box is drawn or clicked, or the full panel at the bottom right.
(async () => {
  const SITE = "https://kripto-takip-sable.vercel.app";
  // Read once: after an update the old tab can no longer ask for it.
  const { version, key } = chrome.runtime.getManifest();
  const saved = await chrome.storage.local.get("code");
  // A random name for this person's journal. It is not linked to CoinGlass or Binance.
  const code = saved.code ?? crypto.randomUUID();
  if (!saved.code) await chrome.storage.local.set({ code });
  /** What is on screen: nothing, the card ("mini") or the full panel ("full"). */
  let view = null;
  /** Keeps the frame loaded while there is a box, so the card opens at once. ✕ turns it off until the next click. */
  let warm = true;
  let at = { x: 0, y: 0 };
  /** Where the clicked box is on the screen, when known. */
  let area = null;
  let state = { status: "off" };
  let shown = "";
  let frame = null;
  let ready = false;
  let slow;
  /** Height the card asked for; 0 until it did. */
  let height = 0;

  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      .open, .box { position: fixed; right: 12px; z-index: 2147483000; font: 600 13px system-ui, sans-serif; color: #dde3ec; }
      .open { bottom: 44px; min-height: 40px; padding: 0 14px; border: 1px solid #6ea8fe; border-radius: 8px; background: #151b26; cursor: pointer; }
      .box { bottom: 44px; width: min(400px, calc(100vw - 24px)); height: min(720px, calc(100vh - 110px)); display: flex; flex-direction: column;
        border: 1px solid #2a3344; border-radius: 10px; overflow: hidden; background: #0c1017; box-shadow: 0 12px 40px #000a; }
      .mini { bottom: auto; right: auto; width: min(320px, calc(100vw - 16px)); height: 300px; max-height: calc(100vh - 16px); }
      .mini .bar button { height: 32px; }
      .busy { opacity: .35; pointer-events: none; }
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
      <div class="bar"><span>Kripto Takip</span><button aria-label="Kapat">✕</button></div>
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
      { type: "state", version, store: !key, code, view: view ?? "mini", ...state },
      SITE,
    );

  /** Beside the pointer and clear of the box itself, so its dots stay in reach; always fully on screen. */
  function place() {
    if (view !== "mini") {
      box.style.left = box.style.top = "";
      return;
    }
    const { offsetWidth: w, offsetHeight: h } = box;
    const before = Math.min(area?.left ?? at.x, at.x) - 24 - w;
    const after = Math.max(area?.right ?? at.x, at.x) + 24;
    const fits = [before, after].filter((x) => x >= 8 && x + w + 8 <= innerWidth);
    const gap = (x) => (x === before ? at.x - x - w : x - at.x);
    const left = fits.sort((a, b) => gap(a) - gap(b))[0] ?? (at.x + 16 + w + 8 <= innerWidth ? at.x + 16 : at.x - 16 - w);
    box.style.left = `${Math.max(8, Math.min(left, innerWidth - w - 8))}px`;
    box.style.top = `${Math.max(8, Math.min(at.y - h / 2, innerHeight - h - 8))}px`;
  }

  function draw() {
    // The page may rebuild itself and drop what it does not know.
    if (!host.isConnected) document.documentElement.append(host);
    // On other CoinGlass pages the button shows that the extension is installed.
    const off = state.status === "off";
    // The box was deleted, or the chart shows another coin.
    if (view === "mini" && state.status === "ok" && !state.position) view = null;
    if (view === "mini" && off) view = null;
    const mini = view === "mini";
    button.hidden = view === "full";
    box.hidden = !view;
    box.classList.toggle("mini", mini);
    box.style.height = off ? "auto" : mini && height ? `${height}px` : "";
    if (off) say("off");
    const needed = !off && (view || (warm && state.position));
    if (needed && !frame) {
      ready = false;
      say("loading");
      clearTimeout(slow);
      slow = setTimeout(() => !ready && frame && say("slow"), 20_000);
      frame = document.createElement("iframe");
      frame.title = "Kripto Takip risk paneli";
      frame.src = `${SITE}/eklenti/panel`;
      box.append(frame);
    }
    if (!needed && frame) {
      // Closed means off: nothing keeps running or receiving data.
      clearTimeout(slow);
      frame.remove();
      frame = null;
      height = 0;
    }
    place();
  }

  function show(next) {
    view = next;
    draw();
    send();
  }

  button.addEventListener("click", () => {
    warm = true;
    show("full");
  });
  root.querySelector(".bar button").addEventListener("click", () => {
    warm = false;
    show(null);
  });
  window.addEventListener("resize", place);

  // While the visitor draws or drags, the card steps aside.
  const onChart = (e) => e.target instanceof HTMLCanvasElement;
  window.addEventListener("pointerdown", (e) => onChart(e) && box.classList.toggle("busy", view === "mini"), true);
  window.addEventListener("pointercancel", () => box.classList.remove("busy"), true);
  window.addEventListener(
    "pointerup",
    (e) => {
      box.classList.remove("busy");
      if (onChart(e)) at = { x: e.clientX, y: e.clientY };
    },
    true,
  );

  window.addEventListener("message", (e) => {
    if (e.source === window && e.origin === location.origin && e.data?.source === "kripto-takip") {
      const next = JSON.stringify(e.data.state);
      const { clicked, hit } = e.data;
      if (next === shown && host.isConnected && (!clicked || view === "full")) return;
      shown = next;
      state = e.data.state;
      // A click on a box opens its card; a click elsewhere on the chart puts it away. The full panel stays.
      if (clicked && view !== "full") {
        view = hit ? "mini" : null;
        area = hit?.area ?? null;
        if (view) warm = true;
      }
      draw();
      send();
    } else if (frame && e.source === frame.contentWindow && e.origin === SITE) {
      if (e.data?.type === "ready") {
        ready = true;
        say(null);
        send();
      } else if (e.data?.type === "size" && Number.isFinite(e.data.height)) {
        // The bar above the frame and the borders.
        height = Math.ceil(e.data.height) + 34;
        draw();
      } else if (e.data?.type === "full") show("full");
    }
  });
  draw();
})();
