import { afterEach, expect, it, vi } from "vitest";
import { runRecord } from "./serverRecord";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("follows open trades on every call, also when the estimates are not due", async () => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "test");
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${url.split("/rest/v1/")[1]}`);
    return Response.json([]);
  });
  expect(await runRecord()).toEqual({ skipped: true, followed: 0, errors: [] });
  expect(calls).toHaveLength(2);
  const before = /^GET trades\?.*done=is\.false&updated_at=lt\.([^&]+)&/.exec(calls[1])?.[1];
  // Trades looked at a moment ago are left alone.
  expect(Date.now() - Date.parse(before!)).toBeGreaterThanOrEqual(10 * 60_000);
});
