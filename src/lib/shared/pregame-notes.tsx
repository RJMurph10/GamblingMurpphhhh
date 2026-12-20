/**
 * Per-league footnotes for the Markets tab's pregame model, and the small helpers that turn each
 * league's team and odds shapes into the panel's (research: claude/pregame-models.md).
 */
import type { PregameNotes, PregameSide } from "@/components/shared/PregameMarketsPanel";
import { TeamLogo } from "@/components/shared/booth";
import type { Game } from "@/data/shared/games";
import { teamLogo, type Team } from "@/data/shared/teams";
import { homeLine } from "./season-pulse";
import type { PregameLines } from "./pregame";

const NO_PROJECTION = "No line is posted for this game yet, so there's nothing to price.";
const FIFTY =
  "The two sides of the posted line are set to 50/50: nothing we tested beat the market there. The value is in alternate lines.";

export const PREGAME_NOTES: Record<"cbb" | "wcbb" | "cfb" | "nhl" | "clax", PregameNotes> = {
  cbb: {
    moneyline:
      "Win chance is the books' moneyline with the bookmaker's margin taken out, stretched slightly (the college market runs a little underconfident). On 11,172 games (2024-25 and 2025-26) it picked 72.5% of winners vs 71.8% for ESPN's Matchup Predictor, and was more accurate in both seasons.",
    projected: NO_PROJECTION,
    spreadOnly:
      "No moneyline is posted, so the win chance comes from the spread: how often teams favored by that much have won since 2019-20.",
    projectedLine: "",
    outcomes: (kind) =>
      `Each bar is the chance of that exact final ${kind === "margin" ? "margin" : "total"}, from 35,518 games (2019-20 to 2025-26) with a similar line${kind === "margin" ? "; there are no ties" : ""}. ${FIFTY}`,
  },
  wcbb: {
    moneyline:
      "No spread is posted, so the win chance is the moneyline with the bookmaker's margin taken out.",
    projected: NO_PROJECTION,
    spreadOnly:
      "Win chance comes from the spread: how often teams favored by that much have won since 2021-22. Women's lines are thin markets: on the 1,777 games where ESPN has a Matchup Predictor, ESPN was slightly more accurate (log loss 0.462 vs 0.467).",
    projectedLine: "",
    outcomes: (kind) =>
      `Each bar is the chance of that exact final ${kind === "margin" ? "margin" : "total"}, from 14,706 games (2021-22 to 2025-26) with a similar line${kind === "margin" ? "; there are no ties" : ""}. ${FIFTY}`,
  },
  cfb: {
    moneyline:
      "No spread is posted, so the win chance is the moneyline with the bookmaker's margin taken out.",
    projected: NO_PROJECTION,
    spreadOnly:
      "Win chance comes from the spread: how often FBS teams favored by that much have won (2013–2025). On 2,998 games (2022–2025) it was more accurate than ESPN's Matchup Predictor in all 4 seasons (log loss 0.524 vs 0.533); the moneyline did worse than the spread.",
    projectedLine: "",
    outcomes: (kind) =>
      `Each bar is the chance of that exact final ${kind === "margin" ? "margin" : "total"}, from 8,807 FBS games (2013–2025) with a similar line, keeping how often games land on key numbers${kind === "margin" ? " (3, 7, 10, 14); there are no ties" : ""}. ${FIFTY}`,
  },
  nhl: {
    moneyline:
      "Win chance is the moneyline with the bookmaker's margin taken out. ESPN has no NHL predictor to compare it with.",
    projected: NO_PROJECTION,
    spreadOnly: "No moneyline is posted for this game yet.",
    projectedLine: "",
    outcomes: (kind) =>
      kind === "margin"
        ? "Each bar is the chance of that exact final goal margin, from 3,215 games (2024-25 on) with a similar win chance; no ties (overtime and shootouts decide). The puck line isn't set to 50/50, since its price carries the lean. On 2025-26 games the model put puck-line covers at 47% when 44% came in, so treat it as a guide."
        : "Each bar is the chance of that exact final total, from 3,215 games (2024-25 on) with the same total. The two sides of the posted total are set to 50/50: nothing we tested beat the market there.",
  },
  clax: {
    moneyline:
      "Win chance is DraftKings' moneyline with the bookmaker's margin taken out. On 1,945 games (2023 to 2026, from Dan Arestia's sheets) the moneyline favorite won 74.4%.",
    projected: NO_PROJECTION,
    spreadOnly: "No moneyline was posted for this game.",
    projectedLine: "",
    outcomes: (kind) =>
      kind === "margin"
        ? "Each bar is the chance of that exact final goal margin, from 2,239 Division I games (2023 to 2026) with a similar DraftKings spread; no ties (sudden-victory overtime decides)."
        : "Each bar is the chance of that exact final total, from 2,239 Division I games (2023 to 2026) with a similar DraftKings total.",
  },
};

/** A league team (college hoops, NHL…) as the panel shows it. */
export const pregameSide = (t: { abbr: string; color: string; logo: string }): PregameSide => ({
  abbr: t.abbr,
  color: t.color.startsWith("#") ? t.color : `#${t.color}`,
  logoUrl: t.logo,
  logo: <img src={t.logo} alt={t.abbr} className="size-12 object-contain sm:size-16" />,
});

/** A football team (NFL / college) as the panel shows it. */
export const footballSide = (t: Team): PregameSide => ({
  abbr: t.abbr,
  color: t.color,
  logoUrl: teamLogo(t),
  logo: <TeamLogo team={t} className="size-12 sm:size-16" />,
});

/** A football game's posted line, home perspective. */
export function footballLines(game: Game): PregameLines | null {
  const hl = homeLine(game);
  const lines: PregameLines = {
    homeFavoredBy: hl == null ? null : -hl,
    total: Number.isFinite(game.total) && game.total > 0 ? game.total : null,
    homeMoneyline: game.odds?.homeMoneyline ?? null,
    awayMoneyline: game.odds?.awayMoneyline ?? null,
  };
  return lines.homeFavoredBy == null && lines.total == null && lines.homeMoneyline == null
    ? null
    : lines;
}
