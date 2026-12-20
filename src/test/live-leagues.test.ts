import { afterEach, describe, expect, it, vi } from "vitest";

describe("live leagues", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("names the leagues with a game in progress and sends a User-Agent", async () => {
    const seen: (string | undefined)[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        seen.push((init?.headers as Record<string, string> | undefined)?.["User-Agent"]);
        const live = /football\/nfl|basketball\/nba/.test(url);
        return new Response(
          JSON.stringify({ events: [{ status: { type: { state: live ? "in" : "post" } } }] }),
        );
      }),
    );
    const { fetchLiveLeagues } = await import("@/lib/shared/live-leagues.server");
    expect((await fetchLiveLeagues()).sort()).toEqual(["nba", "nfl"]);
    expect(seen.every(Boolean)).toBe(true);
  });

  it("doesn't keep an all-failed answer", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        return new Response("no", { status: 403 });
      }),
    );
    const { fetchLiveLeagues } = await import("@/lib/shared/live-leagues.server");
    expect(await fetchLiveLeagues()).toEqual([]);
    const first = calls;
    await fetchLiveLeagues();
    expect(calls).toBe(first * 2);
  });
});
