import { learn } from "./learn";
import type { Candle } from "./types";

/** Learning takes up to a second or two on a phone, so it runs off the page's thread. */
self.onmessage = (e: MessageEvent<{ key: string; candles: Candle[] }>) =>
  self.postMessage({ key: e.data.key, result: learn(e.data.candles) });
