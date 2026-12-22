import { createStore } from "../store";

export type ConnState = "connecting" | "open" | "retrying";

/** State of every open connection, by name. */
export const connections = createStore<Record<string, ConnState>>({});

/** Klines, mark price, tickers and liquidations. Never mix with /public streams. */
export const FUTURES_MARKET = "wss://fstream.binance.com/market/stream?streams=";
export const SPOT = "wss://stream.binance.com:9443/stream?streams=";

interface Options {
  name: string;
  base: string;
  streams: string[];
  onMessage: (data: unknown, stream: string) => void;
  /** Called on every reconnect (not the first connect), to refill gaps. */
  onReconnect?: () => void;
  /** Reconnect if nothing arrives for this long. */
  staleMs?: number;
}

export function openStream({ name, base, streams, onMessage, onReconnect, staleMs = 45_000 }: Options): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let failures = 0;
  let everOpen = false;
  let lastMessage = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const report = (s: ConnState | null) =>
    connections.set((prev) => {
      const next = { ...prev };
      if (s) next[name] = s;
      else delete next[name];
      return next;
    });

  const connect = () => {
    if (closed) return;
    clearTimeout(timer);
    lastMessage = Date.now();
    const socket = new WebSocket(base + streams.join("/"));
    ws = socket;
    socket.onopen = () => {
      if (socket !== ws) return;
      report("open");
      if (everOpen) onReconnect?.();
      everOpen = true;
    };
    socket.onmessage = (e) => {
      if (socket !== ws) return;
      failures = 0;
      lastMessage = Date.now();
      const { stream, data } = JSON.parse(e.data as string);
      if (stream) onMessage(data, stream);
    };
    socket.onclose = () => {
      if (socket === ws) retry();
    };
  };

  const retry = () => {
    if (closed) return;
    ws = null;
    report("retrying");
    const delay = Math.min(30_000, 1000 * 2 ** failures++) * (0.75 + Math.random() * 0.5);
    clearTimeout(timer);
    timer = setTimeout(connect, delay);
  };

  const drop = () => {
    const old = ws;
    ws = null;
    old?.close();
  };

  const watchdog = setInterval(() => {
    if (ws && Date.now() - lastMessage > staleMs) {
      drop();
      retry();
    }
  }, 5_000);

  const onOnline = () => {
    if (closed) return;
    drop();
    failures = 0;
    connect();
  };
  window.addEventListener("online", onOnline);

  report("connecting");
  connect();

  return () => {
    closed = true;
    clearTimeout(timer);
    clearInterval(watchdog);
    window.removeEventListener("online", onOnline);
    drop();
    report(null);
  };
}
