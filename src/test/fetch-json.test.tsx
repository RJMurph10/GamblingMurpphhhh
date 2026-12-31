import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { fetchJson } from "@/lib/shared/fetch-json";

const answer = (status: number, body: unknown = {}) => ({
  status,
  ok: status < 400,
  json: async () => body,
});
const state = vi.hoisted(() => ({ q: {} as object }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => state.q }));
vi.mock("@tanstack/react-router", () => ({ Link: () => null }));

afterEach(() => vi.unstubAllGlobals());

describe("saved files", () => {
  it("tries again after a failed request", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(answer(429))
      .mockResolvedValueOnce(answer(200, { a: 1 }));
    vi.stubGlobal("fetch", f);
    expect(await fetchJson("x", 0)).toEqual({ a: 1 });
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("throws instead of answering nothing, except when there is no such file", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(503)));
    await expect(fetchJson("x", 0)).rejects.toThrow("503");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(404)));
    expect(await fetchJson("x", 0)).toBeNull();
  });
  it("the lacrosse dashboard says so when the model didn't load", async () => {
    state.q = { data: undefined, isError: true, refetch: () => {} };
    const { ClaxModelPulse } = await import("@/components/clax/ClaxModel");
    render(<ClaxModelPulse season={2026} />);
    expect(screen.getByText("Try again")).toBeTruthy();
  });
});
