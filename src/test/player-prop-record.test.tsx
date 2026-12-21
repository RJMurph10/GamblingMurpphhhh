import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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
  });
});
