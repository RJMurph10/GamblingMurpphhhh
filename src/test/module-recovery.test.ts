import { afterEach, describe, expect, it, vi } from "vitest";
import { isModuleLoadError, recoverModuleLoad } from "@/lib/shared/module-recovery";

afterEach(() => vi.unstubAllGlobals());

describe("failed route downloads", () => {
  it("recognizes the reported module-script failure without masking ordinary errors", () => {
    expect(isModuleLoadError(new Error("Importing a module script failed."))).toBe(true);
    expect(isModuleLoadError(new TypeError("Failed to fetch dynamically imported module: /assets/game.js"))).toBe(true);
    expect(isModuleLoadError(new Error("Game not found"))).toBe(false);
  });

  it("reloads the current game once and prevents repeated reloads", () => {
    const values = new Map<string, string>();
    const reload = vi.fn();
    vi.stubGlobal("window", {
      location: { pathname: "/games/espn-401873096", reload },
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
    });
    expect(recoverModuleLoad(new Error("Importing a module script failed."))).toBe(true);
    expect(recoverModuleLoad(new Error("Importing a module script failed."))).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(recoverModuleLoad(new Error("Game not found"))).toBe(false);
  });
});