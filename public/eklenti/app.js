// Kripto Takip on CoinGlass. The site serves this file and the installed extension loads it on every visit, so a
// change here reaches everyone without a new install. The extension also carries a copy, used when the site's
// file cannot be loaded. It runs inside the CoinGlass page and never sees the journal code: see bridge.js.
(() => {
  /** One copy per page, whichever comes first. */
  function start() {
    if (window.__kriptoTakip || location.hostname !== "www.coinglass.com") return;
    window.__kriptoTakip = true;
    run();
  }
  // The site's copy starts at once. The extension's own copy first gives that one a few seconds.
  if (document.currentScript) return start();
  let tries = 0;
  const wait = setInterval(() => {
    if (document.getElementById("kripto-takip-app") && ++tries < 16) return;
    clearInterval(wait);
    start();
  }, 500);

  function run() {
    const SITE = "https://kripto-takip-sable.vercel.app";

    // Reading: only the chart's coin, interval and the visitor's own drawings. CoinGlass has no public way to do
    // this, so a change on their side can break it: that is reported, never guessed around.
    const SIDES = { longPosition: "long", shortPosition: "short" };
    const isNumber = (v) => typeof v === "number" && Number.isFinite(v);
    const reactKey = (node) => Object.keys(node).find((k) => /^__react(Container|Fiber)/.test(k));

    /** Where the page's React trees start. Another extension can add a tree of its own, so all are searched. */
    function roots() {
      const found = new Set();
      for (const node of [document, ...document.querySelectorAll("*")]) {
        // Nodes inside a tree carry a Fiber; only its container starts one.
        const key = Object.keys(node).find((k) => k.startsWith("__reactContainer"));
        if (key) found.add(node[key]);
      }
      if (!found.size) {
        const node = [...document.querySelectorAll("*")].find(reactKey);
        if (node) found.add(node[reactKey(node)]);
      }
      return [...found].map((fiber) => {
        while (fiber.return) fiber = fiber.return;
        return fiber.stateNode?.current ?? fiber;
      });
    }

    let known = [];
    /** Finds the chart data that the page itself passes between its parts. */
    function find() {
      // The full search of the page is only repeated when the last place no longer works.
      const last = search(known);
      if (last.cells && last.workspaces) return last;
      known = roots();
      return search(known);
    }

    function search(from) {
      const stack = from.map((fiber) => fiber.stateNode?.current ?? fiber);
      let cells, workspaces;
      while (stack.length && !(cells && workspaces)) {
        const fiber = stack.pop();
        const props = fiber.memoizedProps;
        if (props && typeof props === "object") {
          if (props.cells?.cells instanceof Map) cells = props.cells.cells;
          if (props.store?.state?.workspaces) workspaces = props.store.state;
        }
        if (fiber.sibling) stack.push(fiber.sibling);
        if (fiber.child) stack.push(fiber.child);
      }
      return { cells, workspaces };
    }

    /** Where a box is on the screen; null when that cannot be told, which only costs a nicer place for the card. */
    function areaOf(layer, box) {
      try {
        const dots = layer.handlesOf(box, layer.geometry(box));
        const { x, y } = layer.chart.root.getBoundingClientRect();
        const [xs, ys] = [dots.map((d) => x + d.x), dots.map((d) => y + d.y)];
        const area = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
        return Object.values(area).every(isNumber) ? area : null;
      } catch {
        return null;
      }
    }
    const inside = (a, p) => !!a && p.x >= a.left && p.x <= a.right && p.y >= a.top && p.y <= a.bottom;

    /** null when the page is not built the way this extension knows. `click` is a point on the screen. */
    function readChart(click) {
      const { cells, workspaces } = find();
      const workspace = workspaces?.workspaces[workspaces.activeId];
      const chart = workspace?.charts?.find((c) => c.id === workspace.activeChart) ?? workspace?.charts?.[0];
      const layer = cells?.get(chart?.id)?.drawings;
      if (!chart?.instrument?.symbol || !Array.isArray(layer?.drawings)) return null;
      const positions = layer.drawings.filter((d) => SIDES[d.type]);
      // CoinGlass itself only reacts to a box's lines and dots; a click inside the box counts here too.
      const selected =
        positions.find((d) => d.id === layer.selectedId) ?? (click && positions.findLast((d) => inside(areaOf(layer, d), click)));
      const box = selected ?? positions.at(-1);
      const prices = box?.points?.map((p) => p.price);
      if (box && !(prices?.length === 3 && prices.every(isNumber))) return null;
      return {
        status: "ok",
        exchange: String(chart.instrument.exchange),
        symbol: String(chart.instrument.symbol),
        base: String(chart.instrument.baseAsset),
        interval: String(chart.interval),
        position: box ? { id: String(box.id), side: SIDES[box.type], entry: prices[0], target: prices[1], stop: prices[2] } : null,
        // Only after a click: the box it was on.
        hit: click && selected ? { area: areaOf(layer, selected) } : null,
        tools: [...new Set(layer.drawings.map((d) => String(d.type)).filter((t) => !SIDES[t]))].slice(0, 20),
        lines: layer.drawings
          .filter((d) => !SIDES[d.type] && Array.isArray(d.points))
          .slice(0, 20)
          .map((d) => ({
            type: String(d.type),
            points: d.points.slice(0, 10).map((p) => ({ time: p.time, price: p.price })),
          })),
      };
    }

    /** When the chart was last readable, or when this page was opened. */
    let since = Date.now();
    let path = "";
    function read(click) {
      if (location.pathname !== path) {
        path = location.pathname;
        since = Date.now();
      }
      if (/\/tv(\/|$)/.test(path)) return { status: "old" };
      if (!/\/legend(\/(?!about)|$)/.test(path)) return { status: "off" };
      let chart = null;
      try {
        chart = readChart(click);
      } catch {
        // Reported below when it lasts.
      }
      if (chart) since = Date.now();
      return chart ?? { status: Date.now() - since > 20_000 ? "unreadable" : "loading" };
    }


    // Showing: a small card beside the pointer when a Long/Short box is drawn or clicked, or the full panel at the
    // bottom right.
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
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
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
    `);
    root.adoptedStyleSheets = [sheet];
    root.innerHTML = `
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
        { type: "state", view: view ?? "mini", ...state },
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

    /** Takes over what was read. `click` is where the visitor clicked the chart, if that is why it was read. */
    function post(click) {
      const { hit = null, ...found } = read(click);
      const next = JSON.stringify(found);
      if (next === shown && host.isConnected && (!click || view === "full")) return;
      shown = next;
      state = found;
      // A click on a box opens its card; a click elsewhere on the chart puts it away. The full panel stays.
      if (click && view !== "full") {
        view = hit ? "mini" : null;
        area = hit?.area ?? null;
        if (view) warm = true;
      }
      draw();
      send();
    }

    window.addEventListener("message", (e) => {
      if (!frame || e.source !== frame.contentWindow || e.origin !== SITE) return;
      if (e.data?.type === "ready") {
        ready = true;
        say(null);
        send();
      } else if (e.data?.type === "size" && Number.isFinite(e.data.height)) {
        // The bar above the frame and the borders.
        height = Math.ceil(e.data.height) + 34;
        draw();
      } else if (e.data?.type === "full") show("full");
    });

    setInterval(() => !document.hidden && post(), 1000);
    // Right after a click or drag on the chart, once the page has handled it itself.
    let down = null;
    window.addEventListener("pointerdown", (e) => (down = { x: e.clientX, y: e.clientY }), true);
    window.addEventListener(
      "pointerup",
      (e) => {
        if (!(e.target instanceof HTMLCanvasElement)) return;
        const moved = !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5;
        // Dragging the chart from inside a box is not a click on that box.
        const click = moved ? { x: NaN, y: NaN } : { x: e.clientX, y: e.clientY };
        setTimeout(() => post(click), 80);
      },
      true,
    );
    draw();
  }
})();
