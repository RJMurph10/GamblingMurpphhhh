import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DriveTable, PlayByPlay } from "@/components/shared/booth";
import type { Game } from "@/data/shared/games";
import { registerTeams, teamByAbbr, type Team } from "@/data/shared/teams";

const college = (id: string, abbr: string, city: string): Team =>
  ({
    ...teamByAbbr("MIA")!,
    id: `cfb-${id}`,
    abbr,
    city,
    name: city,
    league: "cfb",
    logo: `https://example.com/${id}.png`,
  }) as Team;
const miami = college("2390", "MIA", "Miami");
const utah = college("254", "UTAH", "Utah");
const aggies = college("245", "TA&M", "Texas A&M");
registerTeams([miami, utah, aggies]);

const play = (header: string, i: number) => ({ id: String(i), text: "Timeout", header }) as never;
const logos = () => screen.getAllByRole("img").map((x) => x.getAttribute("src"));

describe("yard marks use the game's own teams", () => {
  it("shows Miami's and Utah's logos in a college game, not the Dolphins'", () => {
    const { container } = render(
      <PlayByPlay
        game={{ awayTeamId: utah.id, homeTeamId: miami.id }}
        plays={[play("2nd & 10 at MIA 44", 1), play("1st & 10 at UTAH 25", 2)]}
      />,
    );
    expect(logos()).toEqual([miami.logo, utah.logo]);
    expect(container.textContent).not.toMatch(/MIA|UTAH/);
  });
  it("reads an abbreviation with an ampersand", () => {
    render(
      <PlayByPlay
        game={{ awayTeamId: aggies.id, homeTeamId: miami.id }}
        plays={[play("1st & 10 at TA&M 30", 1)]}
      />,
    );
    expect(logos()).toEqual([aggies.logo]);
  });
  it("still shows NFL logos, with ESPN's other spellings", () => {
    render(
      <PlayByPlay
        game={{ awayTeamId: teamByAbbr("MIA")!.id, homeTeamId: teamByAbbr("LAR")!.id }}
        plays={[play("2nd & 10 at MIA 44", 1), play("1st & 10 at LA 25", 2)]}
      />,
    );
    expect(logos()[0]).toMatch(/mia/i);
    expect(logos()[1]).toMatch(/lar/i);
  });
  it("uses them for where a drive started", () => {
    const drive = {
      index: 1,
      quarter: 1,
      plays: 5,
      yards: 20,
      result: "PUNT",
      teamId: utah.id,
      startAt: "MIA 25",
    };
    render(
      <DriveTable
        game={
          {
            awayTeamId: utah.id,
            homeTeamId: miami.id,
            drives: [drive],
          } as unknown as Game
        }
      />,
    );
    expect(logos()).toContain(miami.logo);
    expect(logos().join()).not.toMatch(/nfl/);
  });
});
