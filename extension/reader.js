// Runs inside the CoinGlass page. Reads only the chart's coin, interval and the visitor's own drawings.
// CoinGlass has no public way to do this, so a change on their side can break it: that is reported, never guessed around.
(() => {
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

  function post(click) {
    const { hit = null, ...state } = read(click);
    window.postMessage({ source: "kripto-takip", clicked: !!click, hit, state }, location.origin);
  }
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
})();
