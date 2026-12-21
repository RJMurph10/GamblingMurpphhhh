import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PlayerPropRecord, propNameKey } from "@/components/nfl/PlayerPropRecord";

describe("NFL player prop record", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("matches names like the build script", () => {
    expect(propNameKey("Brian Robinson Jr.")).toBe("brian robinson");
    expect(propNameKey("Amon-Ra St. Brown")).toBe("amonra st brown");
  });

  it("shows each market's over-under record and units, the best side, and touchdowns", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              players: {
                "christian mccaffrey": {
                  name: "Christian McCaffrey",
                  team: "SF",
                  m: {
                    "Rec yds": [10, 4, 0, 4.67, -6.52, 45.57],
                    "Rush yds": [5, 9, 0, -4.78, 2.8, 67.21],
                  },
                  td: {
                    games: 13,
                    any: 9,
                    first: [3, 13, 1.85],
                    last: [1, 13, -5.5],
                    two: [0, 0, 0],
                  },
                },
                "puka nacua": {
                  name: "Puka Nacua",
                  team: "LAR",
                  m: { "Rec yds": [11, 3, 0, 7.1, -8.2, 80.5] },
                },
              },
            }),
          ),
      ),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PlayerPropRecord name="Christian McCaffrey" position="RB" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("10-4")).toBeTruthy();
    expect(screen.getByText("Over +4.7u (+33%)")).toBeTruthy();
    expect(screen.getByText("Under +2.8u (+20%)")).toBeTruthy();
    expect(screen.getByText("9/13")).toBeTruthy();
    expect(screen.getByText("3-10")).toBeTruthy();
    expect(screen.queryByText("2+ TDs")).toBeNull();
    expect(screen.getByText(/rec yds/).textContent).toContain("+4.7u");
    // tapping a box ranks every player on it, best units first, this player highlighted
    fireEvent.click(screen.getByText("Rec yds"));
    expect(await screen.findByText("Rec yds ranking")).toBeTruthy();
    expect(screen.getByText("Rec yds ranking").textContent).toContain("#2 of 2");
    const names = screen.getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(names[0]).toContain("Puka Nacua");
    expect(names[1]).toContain("Christian McCaffrey");
    fireEvent.click(screen.getByText("under"));
    expect(screen.getAllByRole("listitem")[0].textContent).toContain("Christian McCaffrey");
  });
});
