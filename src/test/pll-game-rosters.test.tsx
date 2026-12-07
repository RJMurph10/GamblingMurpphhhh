import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, className }: { children: ReactNode; className?: string }) => (
    <a className={className}>{children}</a>
  ),
}));

import fixture from "./fixtures/pll-2026.json";
import { fetchPllSeason } from "@/lib/pll/pll.server";
import { gameRoster } from "@/lib/pll/game-rosters";
import { PllGameRosters } from "@/components/pll/PllGameRosters";

afterEach(() => vi.unstubAllGlobals());

async function season2026() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (String(url).includes("/teams") ? fixture.teams : fixture.scoreboard),
    })),
  );
  return fetchPllSeason(2026);
}

describe("PLL game-day rosters (2026)", () => {
  it("every finished summer game has a roster for both clubs", async () => {
    const s = await season2026();
    const summer = s.games.filter(
      (g) => g.status === "final" && (g.phase === "regular" || g.phase === "playoffs"),
    );
    expect(summer.length).toBe(53);
    let exact = 0;
    for (const g of summer)
      for (const id of [g.home.teamId, g.away.teamId]) {
        const r = gameRoster(g, s, id);
        expect(r?.players.length ?? 0).toBeGreaterThanOrEqual(14);
        if (r?.exact) exact++;
        else expect(new Date(r!.from!).getTime()).toBeLessThan(new Date(g.date).getTime());
      }
    // May to July: the game's own box score
    expect(exact).toBeGreaterThanOrEqual(76);
  });
  it("rosters change week to week", async () => {
    const s = await season2026();
    const wat = s.games.filter(
      (g) => g.phase === "regular" && (g.home.teamId === "127637" || g.away.teamId === "127637"),
    );
    const lists = wat
      .map((g) => gameRoster(g, s, "127637"))
      .filter((r) => r?.exact)
      .map((r) =>
        r!.players
          .map((p) => p.name)
          .sort()
          .join("|"),
      );
    expect(new Set(lists).size).toBeGreaterThan(1);
  });
  it("renders one club at a time, with a tab for each", async () => {
    const s = await season2026();
    const g = s.games.find((x) => x.phase === "regular" && x.status === "final")!;
    render(<PllGameRosters game={g} season={s} />);
    expect(screen.getAllByRole("tab").length).toBe(2);
    expect(screen.getAllByText(/\d+ players/).length).toBe(1);
    fireEvent.click(screen.getAllByRole("tab")[1]);
    expect(screen.getAllByRole("tab")[1].getAttribute("aria-selected")).toBe("true");
  });
});

describe("PLL roster graphics (Outlaws 2026)", () => {
  const OUT = "122896";
  const at = async (day: string) => {
    const s = await season2026();
    // the game on this Eastern date
    const g = s.games.find(
      (x) =>
        (x.home.teamId === OUT || x.away.teamId === OUT) &&
        new Date(new Date(x.date).getTime() - 5 * 3_600_000).toISOString().slice(0, 10) === day,
    )!;
    return gameRoster(g, s, OUT)!;
  };
  const status = (r: Awaited<ReturnType<typeof at>>, name: string) =>
    r.players.find((p) => p.name === name)?.status ?? "dressed";

  it("uses every Outlaws game's graphic: 19 dressed plus the protected list", async () => {
    for (const day of ["2026-05-09", "2026-06-27", "2026-08-16", "2026-09-20"]) {
      const r = await at(day);
      expect(r.graphic).toBe(true);
      expect(r.players.filter((p) => p.status !== "protected").length).toBeGreaterThanOrEqual(19);
    }
  });

  it("checks the graphic against the box score", async () => {
    // 5/30: Pat Kavanagh is on the graphic but not in the box score
    expect(status(await at("2026-05-30"), "Pat Kavanagh")).toBe("noBox");
    // 7/25: the homecoming graphic was posted before both games; Byrne and Parnham came off the
    // protected list and O'Neill sat
    const r = await at("2026-07-25");
    expect(status(r, "Nolan Byrne")).toBe("activated");
    expect(status(r, "Kevin Parnham")).toBe("activated");
    expect(status(r, "Brennan O'Neill")).toBe("noBox");
    // 5/09: the protected list didn't play
    expect(status(await at("2026-05-09"), "Nick Grill")).toBe("protected");
  });
});

describe("PLL roster graphics (Cannons 2026)", () => {
  it("covers all 14 Cannons games, protected list included", async () => {
    const s = await season2026();
    const id = "Cannons";
    const club = s.teams.find((t) => t.short === id)!.id;
    const games = s.games.filter(
      (g) =>
        (g.home.teamId === club || g.away.teamId === club) &&
        (g.phase === "regular" || g.phase === "playoffs") &&
        g.status === "final",
    );
    expect(games.length).toBe(14);
    for (const g of games) {
      const r = gameRoster(g, s, club)!;
      expect(r.graphic).toBe(true);
      expect(r.players.some((p) => p.status === "protected" || p.status === "activated")).toBe(
        true,
      );
    }
    // 6/27: Logan Ip was on the protected list but played
    const jun27 = games.find((g) => g.date.startsWith("2026-06-28"))!;
    expect(gameRoster(jun27, s, club)!.players.find((p) => p.name === "Logan Ip")?.status).toBe(
      "activated",
    );
  });
});

describe("PLL roster graphics: every 2026 club", () => {
  it("covers every summer game (Chaos 8/01 assumed from 7/31), and every box-score player is on the graphic", async () => {
    const s = await season2026();
    const missing: string[] = [];
    let added = 0;
    for (const t of s.teams)
      for (const g of s.games.filter(
        (x) =>
          (x.home.teamId === t.id || x.away.teamId === t.id) &&
          x.status === "final" &&
          (x.phase === "regular" || x.phase === "playoffs"),
      )) {
        const r = gameRoster(g, s, t.id);
        if (!r?.graphic) missing.push(`${t.short} ${g.date.slice(0, 10)}`);
        else added += r.players.filter((p) => p.status === "added").length;
      }
    expect(missing).toEqual([]);
    expect(added).toBe(0);
  });
});

describe("PLL roster graphics: 2019 Archers", () => {
  it("shows the graphic on a 2019 game and never a 2026 stand-in", async () => {
    const s = await season2026();
    const g = { ...s.games.find((x) => x.phase === "regular")! };
    const archers = s.teams.find((t) => t.short === "Archers")!.id;
    const other = s.teams.find((t) => t.short === "Chaos")!.id;
    const g19 = {
      ...g,
      season: 2019,
      date: "2019-06-28T23:00:00Z",
      home: { ...g.home, teamId: other },
      away: { ...g.away, teamId: archers },
    };
    const r = gameRoster(g19, s, archers)!;
    expect(r.graphic).toBe(true);
    expect(r.players.length).toBe(20);
    expect(gameRoster(g19, s, other)).toBeUndefined();
  });
});

describe("PLL roster graphics: 2021 Championship (Chaos 14, Whipsnakes 9)", () => {
  it("shows each club's graphic in its own tab", async () => {
    const s = await season2026();
    const g = { ...s.games.find((x) => x.phase === "regular")! };
    const chaos = s.teams.find((t) => t.short === "Chaos")!.id;
    const whips = s.teams.find((t) => t.short === "Whipsnakes")!.id;
    const final21 = {
      ...g,
      season: 2021,
      date: "2021-09-19T19:00:00Z",
      home: { ...g.home, teamId: whips },
      away: { ...g.away, teamId: chaos },
    };
    expect(gameRoster(final21, s, chaos)?.graphic).toBe(true);
    expect(gameRoster(final21, s, whips)?.graphic).toBe(true);
    render(<PllGameRosters game={final21} season={s} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Chaos", "Whipsnakes"]);
    fireEvent.click(tabs[1]);
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    // a Whipsnakes player from their graphic, and none of the Chaos tab's
    expect(screen.getByText("Matt Rambo")).toBeTruthy();
    expect(screen.queryByText("Chris Cloutier")).toBeNull();
  });
});
