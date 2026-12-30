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
      let cells, workspaces, store;
      while (stack.length && !(cells && workspaces)) {
        const fiber = stack.pop();
        const props = fiber.memoizedProps;
        if (props && typeof props === "object") {
          if (props.cells?.cells instanceof Map) cells = props.cells.cells;
          if (props.store?.state?.workspaces) [store, workspaces] = [props.store, props.store.state];
        }
        if (fiber.sibling) stack.push(fiber.sibling);
        if (fiber.child) stack.push(fiber.child);
      }
      return { cells, workspaces, store };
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

    /** CoinGlass's own chart object, for the marks under it; null when it cannot be read. */
    let canvas = null;

    /** null when the page is not built the way this extension knows. `click` is a point on the screen. */
    function readChart(click) {
      const { cells, workspaces } = find();
      const workspace = workspaces?.workspaces[workspaces.activeId];
      const chart = workspace?.charts?.find((c) => c.id === workspace.activeChart) ?? workspace?.charts?.[0];
      const layer = cells?.get(chart?.id)?.drawings;
      canvas = layer?.chart ?? null;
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

    /** Shows another coin in the chart, the way the page's own coin list does. */
    function openCoin(symbol, base) {
      try {
        const { workspaces, store } = find();
        const workspace = workspaces.workspaces[workspaces.activeId];
        const chart = workspace.charts.find((c) => c.id === workspace.activeChart) ?? workspace.charts[0];
        store.setInstrument(workspaces.activeId, chart.id, { exchange: "Binance", symbol, symbolType: "Futures", baseAsset: base });
      } catch {
        // The page has changed: the site still has the coin.
        window.open(`${SITE}/coin/${symbol}`, "_blank", "noopener");
      }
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
      canvas = null;
      try {
        chart = readChart(click);
      } catch {
        // Reported below when it lasts.
      }
      if (chart) since = Date.now();
      return chart ?? { status: Date.now() - since > 20_000 ? "unreadable" : "loading" };
    }


    // Remembered in this browser, on CoinGlass: the coins the visitor follows and what they want to be shown.
    const KEY = "kripto-takip.v1";
    const WANTS = ["toSupport", "toResistance", "support", "resistance"];
    const mine = { list: [], wants: WANTS, learned: false, wish: "", lang: null };
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      if (Array.isArray(saved.list)) mine.list = saved.list.filter((b) => typeof b === "string" && /^[A-Z0-9]{1,20}$/.test(b)).slice(0, 49);
      if (Array.isArray(saved.wants)) mine.wants = WANTS.filter((w) => saved.wants.includes(w));
      mine.learned = saved.learned === true;
      if (typeof saved.wish === "string") mine.wish = saved.wish.slice(0, 500);
      if (saved.lang === "tr" || saved.lang === "en") mine.lang = saved.lang;
    } catch {
      // Unreadable: start again with nothing chosen.
    }
    // Until the visitor chooses: Turkish for whoever has it in the browser or lives by Turkish time.
    const turkish = [...navigator.languages].some((l) => /^tr\b/i.test(l)) || /Istanbul|Turkey/.test(Intl.DateTimeFormat().resolvedOptions().timeZone);
    mine.lang ??= turkish ? "tr" : "en";
    /** The text in the visitor's language. Called while showing something, because the language can change. */
    const say = (tr, en) => (mine.lang === "en" ? en : tr);
    function keep(change) {
      Object.assign(mine, change);
      try {
        localStorage.setItem(KEY, JSON.stringify(mine));
      } catch {
        // Storage full or blocked: it still works until the page is reloaded.
      }
      draw();
      send();
    }
    /** Sends what was typed at the end of the guide. It waits here until that works, so nobody is held up by it. */
    async function sendWish() {
      const wish = mine.wish;
      if (!wish) return;
      try {
        const res = await fetch(`${SITE}/api/wish`, { method: "POST", body: wish, signal: AbortSignal.timeout(20_000) });
        if (res.ok && mine.wish === wish) keep({ wish: "" });
      } catch {
        // Tried again on the next visit.
      }
    }
    const follow = (base, on) => keep({ list: [...mine.list.filter((b) => b !== base), ...(on ? [base] : [])].slice(-49) });

    // Showing: a small card beside the pointer when a Long/Short box is drawn or clicked, and the full panel at the
    // bottom right. Each has a frame of its own, so the card also appears while the panel is open.
    /** Keeps the card's frame loaded while there is a box, so it opens at once. ✕ turns it off until the next click. */
    let warm = true;
    let at = { x: 0, y: 0 };
    /** Where the clicked box is on the screen, when known. */
    let area = null;
    let state = { status: "off" };
    let shown = "";
    const LAYER = 2147483000;

    const host = document.createElement("div");
    const root = host.attachShadow({ mode: "closed" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
        :host { all: initial; }
        * { box-sizing: border-box; }
        [hidden] { display: none !important; }
        .kt { font: 400 14px/1.45 system-ui, sans-serif; color: #dde3ec; }
        button { font: inherit; color: inherit; cursor: pointer; }
        button:focus-visible, textarea:focus-visible, a:focus-visible { outline: 2px solid #6ea8fe; outline-offset: 2px; }
        .stack { position: fixed; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
        .open { position: fixed; width: 104px; height: 28px; padding: 0; border: 1px solid #6ea8fe; border-radius: 6px; background: #151b26; color: #cfe0ff; font-size: 13px; font-weight: 600; white-space: nowrap; }
        .open:hover { background: #1f2a3d; }
        .learn { min-height: 60px; padding: 0 26px; border: 0; border-radius: 12px; background: #f0b04a; color: #1a1306; font-size: 20px; font-weight: 700; animation: glow 1.8s ease-in-out infinite; }
        @keyframes glow { 50% { box-shadow: 0 0 0 8px #f0b04a33, 0 0 34px #f0b04a99; } }
        .warn { max-width: 240px; padding: 6px 10px; border-radius: 6px; background: #151b26; color: #f0b04a; font-size: 12px; }
        .box { position: fixed; right: 12px; bottom: 44px; width: min(400px, calc(100vw - 24px)); height: min(720px, calc(100vh - 110px)); display: flex; flex-direction: column;
          border: 1px solid #2a3344; border-radius: 10px; overflow: hidden; background: #0c1017; box-shadow: 0 12px 40px #000a; }
        .mini { bottom: auto; right: auto; width: min(320px, calc(100vw - 16px)); height: 300px; max-height: calc(100vh - 16px); }
        .mini .bar button { height: 32px; }
        .busy { opacity: .35; pointer-events: none; }
        .bar { display: flex; align-items: center; justify-content: space-between; padding-left: 12px; background: #151b26; font-weight: 600; font-size: 13px; }
        .bar button { width: 40px; height: 40px; border: 0; background: none; font-size: 16px; }
        .bar .lang { width: auto; margin-left: auto; padding: 0 8px; color: #8d99ab; font-size: 12px; } .bar .lang:hover { color: #dde3ec; }
        .note { padding: 14px; line-height: 1.5; }
        .note a { color: #6ea8fe; }
        iframe { flex: 1; border: 0; width: 100%; }

        .add { position: fixed; width: 168px; height: 28px; padding: 0; border: 1px solid #f0b04a88; border-radius: 6px; background: #1d1a12; color: #f0b04a; font-size: 13px; font-weight: 600; white-space: nowrap; }
        .add:hover { background: #2b2414; }
        .add.on { border-color: #2ebd8588; background: #10221b; color: #2ebd85; }

        .mark { position: fixed; left: 0; top: 0; width: 24px; height: 24px; padding: 0; border: 2px solid #1a1306; border-radius: 50%; background: #f7c948; color: #1a1306; font: 800 15px/20px system-ui, sans-serif; text-align: center; box-shadow: 0 0 10px 2px #f7c94899; }
        .mark:hover, .mark.on { box-shadow: 0 0 18px 6px #f7c948cc; }
        .mark.past { background: #b8983f; box-shadow: 0 0 6px 1px #f7c94855; }
        .mark small { position: absolute; right: -8px; top: -8px; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; background: #dde3ec; color: #10151d; font: 700 11px/16px system-ui, sans-serif; }

        .pop { position: fixed; width: min(340px, calc(100vw - 16px)); max-height: min(420px, calc(100vh - 90px)); overflow-y: auto; padding: 14px; border: 1px solid #f0b04a88; border-radius: 10px; background: #0f151f; box-shadow: 0 12px 40px #000c; }
        .item + .item { margin-top: 12px; padding-top: 12px; border-top: 1px solid #242e3c; }
        .when { color: #8d99ab; font-size: 12px; }
        .title { display: block; margin: 4px 0 8px; padding: 0; border: 0; background: none; text-align: left; font-size: 15px; font-weight: 600; line-height: 1.35; }
        .title:hover { text-decoration: underline; }
        .tag { display: inline-block; padding: 2px 8px; border-radius: 5px; font-size: 12px; font-weight: 700; }
        .up { background: #2ebd8526; color: #2ebd85; } .down { background: #f6465d26; color: #ff7085; }
        .neutral { background: #8d99ab26; color: #b4bfce; } .open-tag { background: #f0b04a26; color: #f0b04a; }
        .pop p { margin: 8px 0 0; }
        table { width: 100%; margin-top: 8px; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
        th { color: #8d99ab; font-weight: 400; text-align: right; } th:first-child, td:first-child { text-align: left; }
        td { padding: 4px 0; text-align: right; border-top: 1px solid #242e3c; } td.now { font-weight: 700; }
        .ask { margin-top: 10px; padding: 10px; border-radius: 8px; background: #1c2430; }
        .ask div { display: flex; gap: 8px; margin-top: 8px; }
        .btn { min-height: 38px; padding: 0 14px; border: 0; border-radius: 8px; background: #26313f; font-weight: 600; }
        a.btn { display: inline-flex; align-items: center; text-decoration: none; }
        .btn.main { background: #6ea8fe; color: #08101c; }
        .faint { color: #8d99ab; font-size: 12px; }

        .guide { position: fixed; inset: 0; }
        .hole { position: fixed; border-radius: 10px; box-shadow: 0 0 0 200vmax #04070cd9; transition: all .55s cubic-bezier(.4, 0, .2, 1); }
        .hole.lit { outline: 3px solid #f7c948; outline-offset: 2px; }
        .arrow { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
        .arrow path { fill: none; stroke: #f7c948; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
        .arrow .line { stroke-dasharray: 1; animation: trace .6s .45s ease-out both; }
        .arrow .tip { animation: appear .2s 1s both; }
        @keyframes trace { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
        @keyframes appear { from { opacity: 0; } }
        .talk { position: fixed; width: min(400px, calc(100vw - 24px)); max-height: calc(100vh - 84px); overflow-y: auto; padding: 20px; border-radius: 14px; background: #f4f6fa; color: #10151d; box-shadow: 0 18px 60px #000c; animation: rise .4s .15s ease-out both; }
        @keyframes rise { from { opacity: 0; transform: translateY(14px); } }
        .talk h2 { margin: 0 0 8px; font-size: 22px; line-height: 1.25; }
        .talk p { margin: 8px 0 0; font-size: 16px; line-height: 1.5; }
        .talk ul { margin: 10px 0 0; padding: 0; list-style: none; font-size: 16px; }
        .talk li { padding: 5px 0; }
        .talk .btn { background: #dfe5ee; color: #10151d; } .talk .btn.main { background: #1f6feb; color: #fff; }
        .nav { position: fixed; left: 0; right: 0; bottom: 8px; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 10px; padding: 0 16px; pointer-events: none; }
        .nav button { min-height: 42px; padding: 0 20px; border: 2px solid #f4f6fa; border-radius: 21px; background: #10151d; color: #f4f6fa; font-size: 16px; font-weight: 700; pointer-events: auto; }
        .nav .next { justify-self: end; border-color: #f7c948; background: #f7c948; color: #1a1306; }
        .nav .back { justify-self: start; }
        .nav .end { min-height: 34px; padding: 0 16px; border-width: 1px; font-size: 14px; font-weight: 600; }
        .choice { display: flex; align-items: center; gap: 10px; min-height: 42px; margin-top: 8px; padding: 0 12px; border: 2px solid #cdd5e1; border-radius: 9px; font-size: 16px; cursor: pointer; }
        .choice:has(:checked) { border-color: #1f6feb; background: #e6efff; }
        .choice input { width: 18px; height: 18px; accent-color: #1f6feb; }
        @media (max-height: 720px) { .talk { padding: 14px 18px; } .choice { min-height: 34px; margin-top: 6px; } .talk p { margin-top: 6px; font-size: 15px; } }
        textarea { width: 100%; min-height: 56px; margin-top: 6px; padding: 10px; border: 2px solid #cdd5e1; border-radius: 9px; background: #fff; color: #10151d; font: inherit; font-size: 15px; resize: vertical; }

        .scene { position: fixed; pointer-events: none; }
        .scene > * { position: absolute; }
        .sample { padding: 2px 8px; border-radius: 5px; background: #10151d; color: #8d99ab; font-size: 12px; }
        .win, .lose { left: 34%; width: 32%; }
        .win { bottom: 50%; height: 34%; background: #2ebd8540; border: 1px solid #2ebd85; animation: growUp 6s infinite both; transform-origin: bottom left; }
        .lose { top: 50%; height: 20%; background: #f6465d40; border: 1px solid #f6465d; animation: growUp 6s infinite both; transform-origin: top left; }
        @keyframes growUp { 0%, 12% { transform: scale(0); } 38%, 100% { transform: none; } }
        .hand { width: 30px; height: 30px; margin: -3px 0 0 -8px; filter: drop-shadow(0 2px 3px #000); }
        .hand.draws { animation: draws 6s infinite both; }
        @keyframes draws { 0% { left: 10%; top: 85%; } 12% { left: 34%; top: 50%; } 38%, 100% { left: 66%; top: 17%; } }
        .hand.press { animation: press 5s infinite both; }
        @keyframes press { 0% { transform: translate(90px, 70px); } 35% { transform: none; } 42% { transform: scale(.8); } 49%, 100% { transform: none; } }
        .copy { width: 270px; padding: 12px; border: 1px solid #2a3344; border-radius: 10px; background: #0c1017; box-shadow: 0 12px 40px #000a; font-size: 13px; animation: rise .5s .5s ease-out both; }
        .copy table { margin: 6px 0; } .copy .row { position: relative; height: 40px; margin-top: 8px; font-weight: 700; text-align: center; line-height: 40px; }
        .copy .row span { position: absolute; inset: 0; border-radius: 6px; }
        .before { background: #6ea8fe33; color: #6ea8fe; } .after { background: #143528; color: #2ebd85; animation: after 5s infinite both; }
        @keyframes after { 0%, 44% { opacity: 0; } 50%, 100% { opacity: 1; } }
        .ring { border: 3px solid #f7c948; border-radius: 9px; animation: ring 1.2s ease-in-out infinite; }
        @keyframes ring { 50% { transform: scale(1.04); opacity: .5; } }
        @media (prefers-reduced-motion: reduce) { *, .hole { animation-duration: 1ms !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; transition: none !important; } }
    `);
    root.adoptedStyleSheets = [sheet];
    root.innerHTML = `
      <div class="kt">
        <div class="marks"></div>
        <button class="add" hidden></button>
        <button class="open">Kripto Takip</button>
        <div class="stack">
          <div class="warn" role="status" hidden></div>
          <button class="learn"></button>
        </div>
        <section class="box full" aria-label="Kripto Takip" hidden></section>
        <section class="box mini" hidden></section>
        <section class="pop" hidden></section>
        <div class="guide" role="dialog" aria-modal="true" hidden></div>
      </div>`;
    const $ = (selector) => root.querySelector(selector);
    host.style.cssText = `all: initial; position: relative; z-index: ${LAYER};`;
    /** Everything from outside goes in as text, never as HTML. */
    const el = (tag, className, text, ...children) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      node.append(...children);
      return node;
    };

    const NOTES = {
      off: () =>
        say(
          `Eklenti kurulu ve çalışıyor. Çizimlerini okuyabilmesi için yeni grafiği aç: <a href="https://www.coinglass.com/legend">CoinGlass Legend</a>`,
          `The extension is installed and working. To let it read your drawings, open the new chart: <a href="https://www.coinglass.com/legend">CoinGlass Legend</a>`,
        ),
      loading: () => say("Panel yükleniyor…", "Loading the panel…"),
      slow: () =>
        say(
          `Panel açılamadı. İnternetini kontrol et. Reklam engelleyici açıksa CoinGlass için kapatıp sayfayı yenile. Site açılıyor mu, buradan bakabilirsin: <a href="${SITE}" target="_blank" rel="noopener">Kripto Takip</a>`,
          `The panel could not be opened. Check your connection. If you use an ad blocker, turn it off for CoinGlass and reload the page. See whether the site opens: <a href="${SITE}" target="_blank" rel="noopener">Kripto Takip</a>`,
        ),
    };

    /** A window with the site's panel in it. */
    function makePanel(view, onClose) {
      const box = $(`.box.${view}`);
      box.innerHTML = `<div class="bar"><span>Kripto Takip</span><button class="lang"></button><button class="close">✕</button></div><div class="note" role="status" hidden></div>`;
      const note = box.querySelector(".note");
      box.querySelector(".close").addEventListener("click", onClose);
      box.querySelector(".lang").addEventListener("click", () => {
        keep({ lang: say("en", "tr") });
        translate();
      });
      let said = null;
      let slow;
      return {
        view,
        box,
        open: false,
        frame: null,
        ready: false,
        /** Height the card asked for; 0 until it did. */
        height: 0,
        note(key = said) {
          said = key;
          note.hidden = !key;
          note.innerHTML = key ? NOTES[key]() : "";
        },
        send() {
          this.frame?.contentWindow?.postMessage({ type: "state", view, ...state, list: mine.list, wants: mine.wants, lang: mine.lang }, SITE);
        },
        /** `needed` also loads the frame while the window itself is still closed. */
        draw(needed) {
          box.hidden = !this.open;
          if (needed && !this.frame) {
            this.ready = false;
            this.note("loading");
            clearTimeout(slow);
            slow = setTimeout(() => !this.ready && this.frame && this.note("slow"), 20_000);
            this.frame = document.createElement("iframe");
            this.frame.title = say("Kripto Takip risk paneli", "Kripto Takip risk panel");
            this.frame.src = `${SITE}/eklenti/panel`;
            box.append(this.frame);
          }
          if (!needed && this.frame) {
            // Closed means off: nothing keeps running or receiving data.
            clearTimeout(slow);
            this.frame.remove();
            this.frame = null;
            this.height = 0;
          }
        },
      };
    }
    const full = makePanel("full", () => {
      full.open = false;
      draw();
    });
    const mini = makePanel("mini", () => {
      warm = mini.open = false;
      draw();
    });
    const send = () => {
      full.send();
      mini.send();
    };

    /** Puts the fixed texts in the chosen language; everything else asks for it when it is shown. */
    function translate() {
      host.lang = mine.lang;
      $(".warn").textContent = say("Haberler yüklenemedi, yeniden deneniyor.", "The news could not be loaded, trying again.");
      $(".learn").textContent = say("Eğitim", "Guide");
      mini.box.setAttribute("aria-label", say("Çizdiğin kutunun kartı", "Card of your drawn box"));
      $(".pop").setAttribute("aria-label", say("Haber", "News"));
      $(".guide").setAttribute("aria-label", say("Eklenti eğitimi", "Guide to the extension"));
      for (const { box } of [full, mini]) {
        box.querySelector(".close").setAttribute("aria-label", say("Kapat", "Close"));
        const other = box.querySelector(".lang");
        // The language it changes to, in that language.
        other.textContent = say("English", "Türkçe");
        other.lang = say("en", "tr");
      }
      full.note();
      mini.note();
    }

    /** Beside the pointer and clear of the box itself, so its dots stay in reach; always fully on screen. */
    function place() {
      if (!mini.open) return;
      const { offsetWidth: w, offsetHeight: h } = mini.box;
      // The full panel keeps its place at the right.
      const edge = full.open && innerWidth > 412 + w + 16 ? innerWidth - 412 : innerWidth;
      const before = Math.min(area?.left ?? at.x, at.x) - 24 - w;
      const after = Math.max(area?.right ?? at.x, at.x) + 24;
      const fits = [before, after].filter((x) => x >= 8 && x + w + 8 <= edge);
      const gap = (x) => (x === before ? at.x - x - w : x - at.x);
      const left = fits.sort((a, b) => gap(a) - gap(b))[0] ?? (at.x + 16 + w + 8 <= edge ? at.x + 16 : at.x - 16 - w);
      mini.box.style.left = `${Math.max(8, Math.min(left, edge - w - 8))}px`;
      mini.box.style.top = `${Math.max(8, Math.min(at.y - h / 2, innerHeight - h - 8))}px`;
    }

    const usable = () => state.status === "ok";

    function draw() {
      // The page may rebuild itself and drop what it does not know.
      if (!host.isConnected) document.documentElement.append(host);
      // On other CoinGlass pages the button shows that the extension is installed.
      const off = state.status === "off";
      // The box was deleted, or the chart shows another coin.
      if (off || (usable() && !state.position)) mini.open = false;
      const busy = guide.on;
      // Once opened, the guide is found below the journal in the panel.
      $(".learn").hidden = mine.learned;
      if (off) full.note("off");
      full.box.style.height = off ? "auto" : "";
      mini.box.style.height = mini.height ? `${mini.height}px` : "";
      full.draw(!off && full.open);
      mini.draw(!off && !busy && (mini.open || (warm && !!state.position)));
      if (busy) mini.box.hidden = full.box.hidden = true;
      place();
      placeAdd();
      radar.want();
    }

    $(".open").addEventListener("click", () => {
      full.open = true;
      draw();
      send();
    });
    window.addEventListener("resize", place);

    // While the visitor draws or drags, the card steps aside.
    const onChart = (e) => e.target instanceof HTMLCanvasElement;
    window.addEventListener("pointerdown", (e) => onChart(e) && mini.box.classList.add("busy"), true);
    window.addEventListener("pointercancel", () => mini.box.classList.remove("busy"), true);
    window.addEventListener(
      "pointerup",
      (e) => {
        mini.box.classList.remove("busy");
        if (onChart(e)) at = { x: e.clientX, y: e.clientY };
      },
      true,
    );

    /** Takes over what was read. `click` is where the visitor clicked the chart, if that is why it was read. */
    function post(click) {
      const { hit = null, ...found } = read(click);
      const next = JSON.stringify(found);
      if (next === shown && host.isConnected && !click) return placeAdd();
      shown = next;
      state = found;
      // A click on a box opens its card, also beside the full panel; a click elsewhere on the chart puts it away.
      if (click) {
        mini.open = !!hit;
        area = hit?.area ?? null;
        if (hit) warm = true;
      }
      draw();
      send();
    }

    window.addEventListener("message", (e) => {
      const panel = [full, mini].find((p) => p.frame && e.source === p.frame.contentWindow);
      if (!panel || e.origin !== SITE || !e.data) return;
      const { type, height, base, symbol, on, wants } = e.data;
      const isCoin = (v) => typeof v === "string" && /^[A-Z0-9]{1,30}$/.test(v);
      if (type === "ready") {
        panel.ready = true;
        panel.note(null);
        panel.send();
      } else if (type === "size" && panel === mini && Number.isFinite(height)) {
        // The bar above the frame and the borders.
        mini.height = Math.ceil(height) + 34;
        draw();
      } else if (type === "full") {
        full.open = true;
        mini.open = false;
        draw();
        send();
      } else if (type === "learn") guide.start();
      else if (type === "follow" && isCoin(base)) follow(base, on === true);
      else if (type === "wants" && Array.isArray(wants)) keep({ wants: WANTS.filter((w) => wants.includes(w)) });
      else if (type === "coin" && isCoin(symbol) && isCoin(base)) openCoin(symbol, base);
    });

    // The list button: in the coin's box at the right, in a row of its own that this makes below the first
    // line. CoinGlass has nothing to click there. Without that box it stands above the other buttons.
    const add = $(".marks + .add");
    const opener = $(".open");
    const [ADD, OPEN, GAP] = [168, 104, 6];
    const coinLine = () => document.querySelector('[class*="SymbolDetail_card"] > [class*="SymbolDetail_sub"]');
    /** The chart's first lines hold its prices. They reach the right side on a narrow chart, so there the buttons go below. */
    const isWide = (p) => p.width >= 900;
    /** Where the two buttons stand: beside each other in the row below the coin's first line, or else on the chart. */
    function rowSpot() {
      const line = coinLine();
      if (line) {
        if (line.style.paddingBottom !== "38px") line.style.paddingBottom = "38px";
        const r = line.getBoundingClientRect();
        const [x, y] = [r.left, r.bottom - 32];
        // Scrolled away or behind a window of the page.
        const under = document.elementsFromPoint(x + 20, y + 14).find((n) => n !== host && n !== document.documentElement);
        if (r.width > 0 && under && (under === line || line.contains(under))) return { x, y, inBox: true };
      }
      const p = usable() ? plot() : null;
      return p && { x: p.left + p.width - ADD - GAP - OPEN - 12, y: isWide(p) ? p.top + 12 : p.top + p.height - 48, inBox: false };
    }
    function placeAdd() {
      const base = usable() && /^[A-Z0-9]{1,20}$/.test(state.base) ? state.base : null;
      // The page's loading screen or one of its windows covers the chart: nothing of ours goes on top.
      const p = usable() ? plot() : null;
      const middle = p && document.elementsFromPoint(p.left + p.width / 2, p.top + p.height / 2).find((n) => n !== host);
      const busy = guide.on || (!!middle && !canvas.root.contains(middle));
      const spot = busy ? null : rowSpot();
      add.hidden = !base || !spot;
      opener.hidden = busy || full.open;
      if (spot) {
        Object.assign(add.style, { left: `${spot.x}px`, top: `${spot.y}px` });
        Object.assign(opener.style, { left: `${spot.x + ADD + GAP}px`, top: `${spot.y}px`, right: "", bottom: "" });
      } else Object.assign(opener.style, { left: "", top: "", right: "56px", bottom: "84px" });
      // The rest stands on the chart, where no number of the page is.
      const stack = $(".stack");
      stack.hidden = !p || busy;
      if (p) {
        const beside = spot && !spot.inBox ? 38 : 0;
        Object.assign(stack.style, {
          right: `${innerWidth - p.left - p.width + 12}px`,
          top: isWide(p) ? `${p.top + 12 + beside}px` : "",
          bottom: isWide(p) ? "" : `${innerHeight - p.top - p.height + 20 + beside}px`,
        });
      }
      const on = mine.list.includes(base);
      const text = on ? say("★ Listende, çıkar", "★ On my list, remove") : addText();
      if (add.textContent !== text) add.textContent = text;
      add.classList.toggle("on", on);
      add.setAttribute("aria-pressed", String(on));
    }
    add.addEventListener("click", () => follow(state.base, !mine.list.includes(state.base)));
    document.addEventListener("scroll", () => placeAdd(), { capture: true, passive: true });

    // Marks under the chart: dates known in advance and news about the visitor's coins.
    const radar = {
      marks: [],
      asked: "",
      timer: 0,
      failures: 0,
      /** Asks again when the coins changed. */
      want() {
        const bases = usable() ? [...new Set([state.base, ...mine.list])].filter((b) => /^[A-Z0-9]{1,20}$/.test(b)).sort().join(",") : "";
        const asked = bases && `${bases}&lang=${mine.lang}`;
        if (!asked || asked === this.asked) return;
        this.asked = asked;
        void this.load();
      },
      async load() {
        clearTimeout(this.timer);
        const asked = this.asked;
        let wait = 5 * 60_000;
        try {
          const res = await fetch(`${SITE}/api/radar?coins=${asked}`, { signal: AbortSignal.timeout(25_000) });
          if (!res.ok) throw new Error(String(res.status));
          const list = await res.json();
          if (asked !== this.asked) return;
          this.marks = list.filter((m) => isNumber(m?.time) && typeof m.title === "string" && /^https:\/\//.test(m.url));
          this.failures = 0;
        } catch {
          if (asked !== this.asked) return;
          this.failures++;
          wait = 30_000;
        }
        $(".warn").hidden = this.failures < 2;
        this.timer = setTimeout(() => this.load(), wait);
      },
    };

    const holder = $(".marks");
    /** What stands under the chart now: { x, y, marks, node }. */
    let groups = [];
    let sight = "";
    let covered = 0;
    /** Puts the marks on the line above the dates, at the candle or future day they belong to. */
    function placeMarks(now) {
      requestAnimationFrame(placeMarks);
      let next = [];
      let frame = null;
      try {
        if (canvas && usable() && !document.hidden && radar.marks.length && !guide.on) {
          const { left, top } = canvas.root.getBoundingClientRect();
          const { viewport, height, axisBottom } = canvas;
          frame = [left, top, viewport.width, height - axisBottom, viewport.rightIndex, viewport.barSpacing, canvas.interval, radar.asked];
          const key = `${frame.join()}|${radar.marks.length}|${radar.marks[0]?.id}`;
          if (key === sight) {
            // Windows of the page, such as its menus, go over the marks.
            if (now - covered > 400) {
              covered = now;
              for (const g of groups) {
                const under = document.elementsFromPoint(g.x, g.y).find((n) => n !== host);
                g.node.style.visibility = under && canvas.root.contains(under) ? "" : "hidden";
              }
            }
            return;
          }
          sight = key;
          const y = top + height - axisBottom;
          for (const mark of radar.marks) {
            const index = canvas.indexAtTime(mark.time);
            const x = index === null ? NaN : left + viewport.xOf(Math.floor(index + 1e-6));
            if (!(x > left + 8 && x < left + viewport.width - 8)) continue;
            const near = next.at(-1);
            if (near && x - near.x < 26) near.marks.push(mark);
            else next.push({ x, y, marks: [mark] });
          }
        } else sight = "";
      } catch {
        // The page has changed: no marks is better than marks in the wrong place.
        next = [];
        sight = "";
      }
      if (!next.length && !groups.length) return;
      covered = 0;
      while (holder.children.length > next.length) holder.lastChild.remove();
      groups = next.map((g, i) => {
        const node = holder.children[i] ?? holder.appendChild(newMark());
        const coming = g.marks.some((m) => m.time > Date.now());
        node.className = `mark${coming ? "" : " past"}${pop.group && pop.has(g) ? " on" : ""}`;
        node.style.transform = `translate(${g.x - 12}px, ${g.y - 12}px)`;
        node.replaceChildren("!", ...(g.marks.length > 1 ? [el("small", "", String(g.marks.length))] : []));
        node.setAttribute("aria-label", g.marks.length > 1 ? say(`${g.marks.length} haber`, `${g.marks.length} news`) : g.marks[0].title);
        return Object.assign(g, { node });
      });
      if (pop.group) {
        const same = groups.find((g) => pop.has(g));
        if (same) pop.move(same);
        else pop.close();
      }
    }

    function newMark() {
      const node = el("button", "mark");
      const group = () => groups.find((g) => g.node === node);
      node.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && pop.show(group(), false));
      node.addEventListener("pointerleave", () => pop.leave());
      node.addEventListener("click", () => pop.show(group(), true));
      return node;
    }

    const DAY = { day: "numeric", month: "long", weekday: "long" };
    const HOUR = { ...DAY, hour: "2-digit", minute: "2-digit" };
    /** Turkish time in Turkish; the visitor's own time in English. */
    const when = ({ time, allDay }) =>
      new Intl.DateTimeFormat(say("tr-TR", "en-GB"), { ...(allDay ? DAY : HOUR), ...(mine.lang === "tr" && { timeZone: "Europe/Istanbul" }) }).format(time);
    const EFFECT = {
      up: ["up", "Yükseltebilir", "May lift it"],
      down: ["down", "Düşürebilir", "May push it down"],
      neutral: ["neutral", "Nötr", "Neutral"],
      unread: ["neutral", "Henüz yorumlanmadı", "Not read yet"],
      open: ["open-tag", "Sonuca göre değişir", "Depends on the result"],
    };

    /** One piece of news. Its source opens only after a question, because it leaves CoinGlass. */
    function item(mark) {
      const [tone, ...label] = EFFECT[mark.effect] ?? EFFECT.neutral;
      const title = el("button", "title", mark.title);
      const node = el("div", "item", "", el("div", "when", when(mark)), title, el("span", `tag ${tone}`, say(...label)));
      if (Array.isArray(mark.figures) && mark.figures.length) {
        const row = (tag, cells) => el("tr", "", "", ...cells.map(([text, c]) => el(tag, c, text)));
        node.append(
          el("table", "", "", row("th", [[" "], [say("Önceki", "Previous")], [say("Beklenen", "Expected")], [say("Açıklanan", "Actual")]]),
            ...mark.figures.map((f) => row("td", [[f.name], [f.previous ?? "—"], [f.expected ?? "—"], [f.actual ?? (mark.time > Date.now() ? say("bekleniyor", "pending") : "—"), "now"]]))),
        );
      }
      node.append(el("p", "", mark.note), el("p", "faint", `${mark.source} · ${mark.ai ? say("yapay zekâ yorumu, tahmini", "AI reading, estimate") : say("tahmini", "estimate")}`));
      const ask = el("div", "ask");
      ask.hidden = true;
      const go = el("a", "btn main", say("Evet, kaynağa git", "Yes, go to the source"));
      Object.assign(go, { href: mark.url, target: "_blank", rel: "noopener noreferrer" });
      const no = el("button", "btn", say("Hayır", "No"));
      ask.append(el("strong", "", say("Haberin kaynağına gitmek istiyor musun?", "Do you want to go to the source of this news?")), el("div", "", "", go, no));
      node.append(ask);
      title.addEventListener("click", () => {
        ask.hidden = false;
        pop.pinned = true;
        ask.scrollIntoView({ block: "nearest" });
        pop.move(pop.group);
      });
      no.addEventListener("click", () => (ask.hidden = true));
      return node;
    }

    const pop = {
      node: $(".pop"),
      group: null,
      pinned: false,
      timer: 0,
      has: (g) => g.marks.some((m) => m.id === pop.group?.marks[0].id),
      show(group, pinned) {
        if (!group) return;
        clearTimeout(this.timer);
        const same = this.group && this.has(group);
        this.pinned = pinned || (same && this.pinned);
        if (!same) {
          // What is still to come first, then the newest.
          const now = Date.now();
          const order = (m) => (m.time > now ? m.time - now : 1e13 + now - m.time);
          this.node.replaceChildren(...[...group.marks].sort((a, b) => order(a) - order(b)).map(item));
          this.node.scrollTop = 0;
        }
        this.node.hidden = false;
        this.move(group);
        groups.forEach((g) => g.node.classList.toggle("on", g === group));
      },
      move(group) {
        this.group = group;
        const { offsetWidth: w, offsetHeight: h } = this.node;
        this.node.style.left = `${Math.max(8, Math.min(group.x - w / 2, innerWidth - w - 8))}px`;
        this.node.style.top = `${Math.max(8, group.y - 18 - h)}px`;
      },
      /** Time to move the pointer from the mark to the card. */
      leave() {
        clearTimeout(this.timer);
        if (!this.pinned) this.timer = setTimeout(() => this.close(), 350);
      },
      close() {
        clearTimeout(this.timer);
        this.node.hidden = true;
        this.group = null;
        this.pinned = false;
        groups.forEach((g) => g.node.classList.remove("on"));
      },
    };
    pop.node.addEventListener("pointerenter", () => clearTimeout(pop.timer));
    pop.node.addEventListener("pointerleave", () => pop.leave());
    window.addEventListener("pointerdown", (e) => e.target !== host && pop.group && pop.close(), true);
    window.addEventListener("keydown", (e) => e.key === "Escape" && pop.group && pop.close(), true);

    // The guide: what this extension does with a drawing, step by step. The place it talks about stays lit.
    const HAND = `<svg class="hand" viewBox="0 0 24 24"><path d="M5 2l14 11-6.5.8L9 20z" fill="#fff" stroke="#10151d" stroke-width="1.5"/></svg>`;
    const rectOf = (node) => {
      const r = node?.getBoundingClientRect();
      return r && r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight ? r : null;
    };
    const plot = () => {
      const r = rectOf(canvas?.root);
      return r && { left: r.left, top: r.top, width: canvas.viewport.width, height: canvas.height - canvas.axisBottom };
    };
    /** A part of the chart, as shares of its size. */
    const part = (x, y, w, h) => () => {
      const p = plot();
      return p && { left: p.left + p.width * x, top: p.top + p.height * y, width: p.width * w, height: p.height * h };
    };
    const TOOL = () => rectOf(document.querySelector('button[aria-label="Long Position"], button[aria-label="Short Position"]'));
    const card = (press) => `
      <div class="copy" style="right:12px;top:50%;margin-top:-105px">
        <b style="color:#2ebd85">Long</b> · Stop ${say("%1,20", "1.20%")} · ${say("Hedef %2,10", "Target 2.10%")}
        <table><tr><th>${say("Stopa değme", "Touches stop")}</th><th>${say("1 saat", "1 h")}</th><th>${say("4 saat", "4 h")}</th></tr><tr><td>Long</td><td>${say("%12", "12%")}</td><td>${say("%34", "34%")}</td></tr></table>
        ${say("Stopta", "At stop")} <b style="color:#ff7085">-$13</b>, ${say("hedefte", "at target")} <b style="color:#2ebd85">+$20</b>
        <div class="row"><span class="before">${say("Günlüğe ekle", "Add to journal")}</span>${press}</div>
      </div>`;
    const sample = (style) =>
      `<div class="sample" style="left:8px;bottom:8px">${say("Örnek çizim", "Example")}</div><div class="win" style="${style}"></div><div class="lose" style="${style}"></div>`;
    const STILL = "animation:none;left:8%;width:30%";
    const addText = () => say("☆ Bu coini listeme ekle", "☆ Add coin to my list");
    /** Made anew each time, because the language can change. */
    const stepsOf = () => [
      {
        title: say("Eğitime hoş geldin 👋", "Welcome 👋"),
        text: [
          say(
            "Bu eklenti CoinGlass’ın içinde çalışır. Çizimlerini her zamanki gibi burada yaparsın, başka bir siteye gitmene gerek yok.",
            "This extension works inside CoinGlass. You draw here as you always do; there is no other site to visit.",
          ),
          say("Şimdi neyin nerede olduğunu tek tek göstereceğim.", "Here is where everything is, one step at a time."),
        ],
      },
      {
        title: say("Kutunu buradan al", "Take your box here"),
        text: [
          say(
            "Long ya da Short kutusunu her zamanki yerinden seç. Burada değişen bir şey yok.",
            "Choose the Long or Short box in its usual place. Nothing has changed here.",
          ),
        ],
        target: TOOL,
      },
      {
        title: say("Grafiğe çiz, gerisi bizde", "Draw it, we do the rest"),
        text: [
          say(
            "Kutuyu grafiğe koyduğun an eklenti giriş, hedef ve stop fiyatını kendisi okur. Hiçbir şey yazmazsın.",
            "As soon as the box is on the chart, the extension reads its entry, target and stop. You type nothing.",
          ),
        ],
        target: part(0.25, 0.15, 0.5, 0.6),
        scene: sample("") + HAND.replace('"hand"', '"hand draws"'),
      },
      {
        title: say("Yanında bu kart açılır", "This card opens beside it"),
        text: [
          say(
            "Çizimi bitirince kart kendiliğinden gelir. Fiyatın stopuna değme ihtimalini, stopta ne kaybedip hedefte ne kazanacağını gösterir.",
            "The card comes by itself when you finish drawing. It shows the chance that the price touches your stop, what you lose there and what you gain at the target.",
          ),
          say("Kart gelmezse çizdiğin kutuya bir kez tıkla.", "If it does not appear, click your box once."),
        ],
        target: part(0.2, 0.12, 0.6, 0.66),
        scene: sample(STILL) + card(""),
      },
      {
        title: say("Tek tuş: Günlüğe ekle", "One button: Add to journal"),
        text: [
          say(
            "İşleme girdiysen buna bas. Hedefe mi stopa mı gittiğini eklenti senin yerine izler, bilgisayarın kapalıyken bile.",
            "Press it when you are in the trade. It then follows whether the target or the stop comes first, even while your computer is off.",
          ),
          say("Borsada işlem açmaz, sadece not alır.", "It places no order; it only takes a note."),
        ],
        target: part(0.2, 0.12, 0.6, 0.66),
        scene:
          sample(STILL) +
          card(
            `<span class="after">${say("✓ Günlüğe eklendi", "✓ Added")}</span>${HAND.replace('class="hand"', 'class="hand press" style="position:absolute;left:60%;top:22px"')}`,
          ),
      },
      {
        title: say("Kart hangi çizimde açılır?", "Which drawings open the card?"),
        list: [
          say("✅ Long kutusu", "✅ Long box"),
          say("✅ Short kutusu", "✅ Short box"),
          say("❌ Trend çizgisi, Fibonacci ve diğerleri", "❌ Trend line, Fibonacci and the others"),
        ],
        text: [
          say(
            "Diğer çizimlerini de istediğin gibi yap, onlara karışmaz. Birinde daha kart açılsın istersen eğitimin sonundaki kutuya yazabilirsin.",
            "Make your other drawings as you like; it leaves them alone. If you want a card for another one, tell us in the field at the end of this guide.",
          ),
        ],
      },
      {
        title: say("Haberler grafiğin altında", "News is below the chart"),
        text: [
          say(
            "Sarı ünlem, o gün bir haber ya da açıklama var demek. Grafiği sola kaydırırsan önümüzdeki günleri de görürsün.",
            "A yellow mark means news or an announcement on that day. Drag the chart to the left to see the coming days as well.",
          ),
        ],
        target: () => {
          const p = plot();
          return p && { left: p.left, top: p.top + p.height - 24, width: p.width, height: 46 };
        },
        scene: `<div class="mark" style="position:absolute;left:62%;top:12px">!</div><div class="mark" style="position:absolute;left:80%;top:12px">!</div>`,
      },
      {
        title: say("Ünlemin üstüne gel", "Point at the mark"),
        text: [
          say(
            "Haberi, beklenen rakamı ve coini yükseltebilir mi düşürebilir mi gösterir.",
            "It shows the news, the expected figure and whether it may lift the coin or push it down.",
          ),
          say("Başlığa basarsan haberin kaynağına gidebilirsin.", "Press the headline to go to its source."),
        ],
        target: part(0.3, 0.3, 0.4, 0.7),
        scene: `<div class="sample" style="left:8px;top:8px">${say("Örnek haber", "Example")}</div>
          <div class="copy" style="left:50%;margin-left:-135px;bottom:26px"><span class="when">${say("8 Ocak Cuma 16:30", "Friday 8 January, 13:30")}</span><br><b>${say("ABD tarım dışı istihdam", "US jobs report")}</b><br><span class="tag open-tag" style="margin-top:6px">${say("Sonuca göre değişir", "Depends on the result")}</span>
          <table><tr><th>${say("Önceki", "Previous")}</th><th>${say("Beklenen", "Expected")}</th><th>${say("Açıklanan", "Actual")}</th></tr><tr><td>—</td><td>—</td><td>${say("bekleniyor", "pending")}</td></tr></table></div>
          <div class="mark" style="position:absolute;left:50%;top:auto;bottom:-10px;margin-left:-12px">!</div>${HAND.replace('class="hand"', 'class="hand press" style="left:50%;bottom:-24px"')}`,
      },
      {
        title: say("Bu coini listeme ekle", "Add coin to my list"),
        text: [
          say(
            "Takip etmek istediğin coinde buna bas. Sen çıkarana kadar takipte kalır ve o coinin haberleri önüne düşer.",
            "Press this on a coin you want to follow. It stays on your list until you remove it, and its news comes to you.",
          ),
          say("Çıkarmak için aynı düğmeye bir daha bas.", "Press the same button again to remove it."),
        ],
        target: () => {
          const spot = rowSpot();
          return spot && { left: spot.x - 6, top: spot.y - 6, width: ADD + 12, height: 40 };
        },
        scene: `<div class="add" style="position:absolute;left:6px;top:6px;line-height:26px;text-align:center">${addText()}</div>`,
      },
      {
        title: say("Kripto Takip düğmesi", "The Kripto Takip button"),
        text: [
          say(
            "Buna basınca büyük panel açılır. Destek ve dirence gelen coinler, haberler, tahmini likidasyon bölgeleri ve günlüğün orada.",
            "This opens the full panel: coins at support and resistance, news, estimated liquidation zones and your journal.",
          ),
        ],
        target: () => {
          const spot = rowSpot();
          return spot && { left: spot.x + ADD + GAP - 6, top: spot.y - 6, width: OPEN + 12, height: 40 };
        },
        scene: `<div class="open" style="position:absolute;left:6px;top:6px;line-height:26px;text-align:center">Kripto Takip</div>`,
      },
      { title: say("Hangi coinler sana önerilsin?", "Which coins should it suggest?"), question: true },
    ];
    const CHOICES = [
      ["toSupport", "Desteğe yaklaşanlar", "Nearing support"],
      ["toResistance", "Dirence yaklaşanlar", "Nearing resistance"],
      ["support", "Şu an destekte olanlar", "At support now"],
      ["resistance", "Şu an dirençte olanlar", "At resistance now"],
    ];

    const guide = {
      on: false,
      step: 0,
      node: $(".guide"),
      typed: "",
      start() {
        this.on = true;
        this.step = 0;
        pop.close();
        full.open = mini.open = false;
        keep({ learned: true });
        this.node.replaceChildren();
        this.node.hidden = false;
        draw();
        this.render();
      },
      end() {
        this.on = false;
        this.node.hidden = true;
        this.node.replaceChildren();
        draw();
        send();
        opener.focus();
      },
      go(by) {
        const next = this.step + by;
        if (next < 0 || next >= stepsOf().length) return;
        this.step = next;
        this.render();
      },
      render() {
        const steps = stepsOf();
        const step = steps[this.step];
        const last = this.step === steps.length - 1;
        const spot = step.target?.() ?? null;
        // Kept between steps, so that the light glides from one place to the next.
        const hole = this.node.querySelector(".hole") ?? el("div", "hole");
        hole.classList.toggle("lit", !!spot);
        const to = spot ?? { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
        const pad = spot ? 4 : 0;
        Object.assign(hole.style, { left: `${to.left - pad}px`, top: `${to.top - pad}px`, width: `${to.width + 2 * pad}px`, height: `${to.height + 2 * pad}px` });

        const talk = el("div", "talk", "", el("h2", "", step.title));
        if (step.list) talk.append(el("ul", "", "", ...step.list.map((t) => el("li", "", t))));
        for (const t of step.text ?? []) talk.append(el("p", "", t));
        if (step.question) this.ask(talk);

        const nav = el("div", "nav");
        const [back, end, next] = [el("button", "back", say("← Geri", "← Back")), el("button", "end", say("Eğitimi bitir", "End the guide")), el("button", "next", this.step ? say("İleri →", "Next →") : say("Başla →", "Start →"))];
        back.style.visibility = this.step ? "" : "hidden";
        next.style.visibility = last ? "hidden" : "";
        back.addEventListener("click", () => this.go(-1));
        end.addEventListener("click", () => this.end());
        next.addEventListener("click", () => this.go(1));
        nav.append(back, end, next);

        const parts = [talk, nav];
        if (spot && step.scene) {
          const scene = el("div", "scene");
          Object.assign(scene.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` });
          // Fixed text of this file, nothing from outside.
          scene.innerHTML = step.scene;
          parts.unshift(scene);
        }
        for (const n of [...this.node.children]) if (n !== hole) n.remove();
        if (!hole.isConnected) this.node.append(hole);
        this.node.append(...parts);
        this.position(talk, spot);
        (last ? talk.querySelector("input") : next).focus({ preventScroll: true });
      },
      /** The words go where there is room beside the lit place, with an arrow to it. */
      position(talk, spot) {
        const { offsetWidth: w, offsetHeight: h } = talk;
        const floor = innerHeight - 64;
        const middle = { x: (innerWidth - w) / 2, y: Math.max(8, (floor - h) / 2) };
        if (!spot) return Object.assign(talk.style, { left: `${middle.x}px`, top: `${middle.y}px` });
        const [right, bottom] = [spot.left + spot.width, spot.top + spot.height];
        const gap = 84;
        const clamp = (v, max) => Math.max(12, Math.min(v, max));
        const y = clamp(spot.top + spot.height / 2 - h / 2, floor - h);
        const x = clamp(spot.left + spot.width / 2 - w / 2, innerWidth - w - 12);
        const places = [
          { x: right + gap, y, ok: right + gap + w < innerWidth - 8 },
          { x: spot.left - gap - w, y, ok: spot.left - gap - w > 8 },
          { x, y: spot.top - gap - h, ok: spot.top - gap - h > 8 },
          { x, y: bottom + gap, ok: bottom + gap + h < floor },
        ];
        // On small screens it may cover part of the picture, but never the buttons.
        const p = places.find((q) => q.ok) ?? { x: clamp(right + 12, innerWidth - w - 12), y: clamp(8, floor - h) };
        Object.assign(talk.style, { left: `${p.x}px`, top: `${p.y}px` });
        if (!p.ok) return;
        const inside = (v, low, high) => Math.max(low, Math.min(v, high));
        const side = p.x >= right || p.x + w <= spot.left;
        const from = side ? { x: p.x >= right ? p.x - 8 : p.x + w + 8, y: p.y + h / 2 } : { x: p.x + w / 2, y: p.y >= bottom ? p.y - 8 : p.y + h + 8 };
        const to = side
          ? { x: p.x >= right ? right + 14 : spot.left - 14, y: inside(from.y, spot.top + 6, bottom - 6) }
          : { x: inside(from.x, spot.left + 6, right - 6), y: p.y >= bottom ? bottom + 14 : spot.top - 14 };
        const bend = side ? { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 26 } : { x: Math.min(from.x, to.x) - 26, y: (from.y + to.y) / 2 };
        const angle = Math.atan2(to.y - bend.y, to.x - bend.x);
        const wing = (turn) => `${to.x - 16 * Math.cos(angle + turn)} ${to.y - 16 * Math.sin(angle + turn)}`;
        const holder = el("div");
        holder.innerHTML = `<svg class="arrow" aria-hidden="true"><path class="line" pathLength="1" d="M${from.x} ${from.y} Q${bend.x} ${bend.y} ${to.x} ${to.y}"/><path class="tip" d="M${wing(0.55)} L${to.x} ${to.y} L${wing(-0.55)}"/></svg>`;
        this.node.insertBefore(holder.firstChild, talk);
      },
      ask(talk) {
        talk.append(el("p", "", say("İstediklerini işaretle, panelde yalnızca onlar çıkar. Sonra oradan değiştirebilirsin.", "Tick what you want; the panel shows only those. You can change it there later.")));
        const boxes = CHOICES.map(([value, ...label]) => {
          const input = Object.assign(document.createElement("input"), { type: "checkbox", value, checked: mine.wants.includes(value) });
          talk.append(el("label", "choice", "", input, el("span", "", say(...label))));
          return input;
        });
        const text = Object.assign(document.createElement("textarea"), { maxLength: 500, value: this.typed, placeholder: say("Örneğin: hacmi birden artan coinler", "For example: coins whose volume suddenly rises") });
        text.addEventListener("input", () => (this.typed = text.value));
        const label = el("label", "", "", el("p", "", say("Başka bir isteğin varsa yaz:", "Anything else you wish for?")), text);
        const save = el("button", "btn main", say("Kaydet ve bitir", "Save and finish"));
        save.style.marginTop = "10px";
        talk.append(label, save, el("p", "", say("Eğitime tekrar bakmak istersen: Kripto Takip’i aç, en altta işlem günlüğünün altında.", "To see the guide again: open Kripto Takip, it is at the very bottom, below the trade journal.")));
        save.addEventListener("click", () => {
          const wish = this.typed.trim();
          keep({ wants: boxes.filter((b) => b.checked).map((b) => b.value), ...(wish && { wish }) });
          this.typed = "";
          void sendWish();
          this.end();
          full.open = true;
          draw();
          send();
        });
      },
    };
    $(".learn").addEventListener("click", () => guide.start());
    window.addEventListener("resize", () => guide.on && guide.render());
    window.addEventListener(
      "keydown",
      (e) => {
        if (!guide.on) return;
        // The chart must not react to keys meant for the guide.
        e.stopPropagation();
        const typing = root.activeElement?.tagName === "TEXTAREA";
        if (e.key === "Escape") guide.end();
        else if (!typing && e.key === "ArrowRight") guide.go(1);
        else if (!typing && e.key === "ArrowLeft") guide.go(-1);
        else if (e.key === "Tab") {
          const all = [...guide.node.querySelectorAll("button, input, textarea")].filter((n) => n.style.visibility !== "hidden");
          const i = all.indexOf(root.activeElement) + (e.shiftKey ? -1 : 1);
          all[(i + all.length) % all.length].focus();
          e.preventDefault();
        }
      },
      true,
    );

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
    translate();
    draw();
    requestAnimationFrame(placeMarks);
    void sendWish();
  }
})();
