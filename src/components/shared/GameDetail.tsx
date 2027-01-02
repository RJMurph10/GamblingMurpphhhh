/**
 * Game page body, shared by the NFL and college game routes.
 */
import { footballQuote } from "@/lib/shared/model-tabs";
import { starsOf } from "@/lib/shared/star-tiers";
import { parseSpread, spreadFavorite } from "@/lib/shared/spread-favorite";
import { PregameModelPanel } from "@/components/nfl/PregameModelPanel";
import { PostedLinePregamePanel } from "@/components/shared/PostedLinePregamePanel";
import { useFavoriteGameBets } from "@/components/cfb/use-big-favorites";
import { PREGAME_NOTES, footballLines, footballSide } from "@/lib/shared/pregame-notes";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { keepEarlyPlays } from "@/lib/shared/early-plays";
import { fieldSituation, latestPlay } from "@/lib/shared/live-field";
import { isScoreOrKickoffPlay, useRunningGameClock } from "@/lib/shared/use-running-game-clock";
import {
  DriveTable,
  FootballIcon,
  LineScore,
  PageTitle,
  Panel,
  GameInformation,
  SeasonLeaders,
  PlayByPlay,
  StatComparison,
  OpenSide,
  TeamLogo,
  TimeoutDots,
  SpreadBadge,
  marketResultClass,
} from "@/components/shared/booth";
import { GameCard, TitleRaceLine } from "@/components/shared/GameCard";
import { findPastCfbGame } from "@/data/cfb/past-seasons";
import { findPastNflGame } from "@/data/nfl/past-seasons";
import { BowlMark } from "@/components/cfb/BowlMark";
import { bowlName, bowlOf } from "@/lib/cfb/bowls";
import { titleGameConference } from "@/lib/cfb/cfb-title-games";
import {
  timeTbd,
  gameScore,
  type BoxScoreLine,
  type Game,
  type GameProbabilityPoint,
} from "@/data/shared/games";
import { isOpenSide } from "@/lib/cfb/playoff";
import { isFarOff } from "@/components/shared/UpcomingByDay";
import { isCollegeId, registerTeams, teamById, type Team } from "@/data/shared/teams";
import {
  headshotUrl,
  playerRoute,
  teamRoute,
  teamShort,
  useLeague,
} from "@/lib/shared/league-links";
import { CFB_RULES, cfbBestBets, type CfbPick } from "@/lib/cfb/cfb-model";
import { footballStat, missingFrom } from "@/lib/shared/bet-progress";
import type { GameBet } from "@/lib/shared/game-bets";
import {
  GameBestBets,
  useCfbPropBets,
  useLeadBets,
  useWithBackfill,
} from "@/components/shared/GameBestBets";
import { useNflBets, useNflPropBets } from "@/components/nfl/use-nfl-bets";
import { useCfbPriorSeason, useCfbSchedule } from "@/lib/cfb/use-cfb";
import { getGameWeather, getLiveGame, getTeamSeasonAverages } from "@/lib/shared/espn.functions";
import { showGameStatistics } from "@/lib/shared/game-visibility";
import { GamePropsTab } from "@/components/shared/GamePropsTab";
import { HalftimeLines, LivePropsViews } from "@/components/shared/HalftimeLines";
import { AllLines, fullName } from "@/components/nfl/MoreMarkets";
import { GameQuarters } from "@/components/nfl/QuarterModel";
import { useLineGame } from "@/lib/shared/use-all-lines";
import { fullGameRows, mainLine, type FullBookLine } from "@/lib/nfl/more-markets";
import type { PregameLines } from "@/lib/shared/pregame";
import { MarketsViewTabs } from "@/components/shared/MarketsViewTabs";
import { ProbabilityGraph } from "@/components/shared/ProbabilityGraph";

/* ---------- Interactive 100-Yard Field Visualizer ---------- */

function LiveFieldTrack({ game, away, home }: { game: Game; away: Team; home: Team }) {
  if (game.status !== "live") return null;
  // No ball, lines or down banner at halftime and after a touchdown; a field goal keeps its line.
  const spot = fieldSituation(game, { away: away.abbr, home: home.abbr });
  const plainField = !spot;
  const newestPlay = latestPlay(game);
  if (
    plainField &&
    !/half/i.test(game.clock ?? "") &&
    !newestPlay?.scoring &&
    !isScoreOrKickoffPlay(newestPlay?.text)
  )
    return null;

  const isAwayPossession = spot?.possession === "away";
  const possessingTeam = isAwayPossession ? away : home;
  const text = (spot?.possessionText ?? "").trim().toUpperCase();
  const spotMatch = text.match(/^([A-Z&]{2,5})\s+(\d{1,2})$/);
  const isMidfield = text === "50" || (!!spotMatch && Number(spotMatch[2]) === 50);

  // Calculate ball yard on 0-100 scale
  // 0 = Away endzone, 100 = Home endzone
  let ballYard = 50;

  if (text === "50") {
    ballYard = 50;
  } else {
    const m = text.match(/^([A-Z&]{2,5})\s+(\d{1,2})$/);

    if (m) {
      const side = m[1];
      const yd = parseInt(m[2], 10);

      if (side === away.abbr.toUpperCase()) {
        ballYard = yd;
      } else if (side === home.abbr.toUpperCase()) {
        ballYard = 100 - yd;
      }
    }
  }

  const dist = typeof spot?.distance === "number" && spot?.distance > 0 ? spot?.distance : 10;

  const firstDownYard = isAwayPossession
    ? Math.min(100, ballYard + dist)
    : Math.max(0, ballYard - dist);

  return (
    <div className="mt-4 overflow-hidden rounded-lg border border-emerald-500/20 bg-[#091b11] p-3 shadow-inner">
      {!plainField ? (
        <>
          {/* Field status banner */}
          <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-emerald-400">
            <span className="flex items-center gap-1.5 font-semibold text-foreground">
              <FootballIcon isRedZone={spot?.isRedZone} />
              <span>{spot?.downDistance ?? "1st & 10"}</span>
              <span className="text-mute">·</span>
              <span className="inline-flex items-center gap-1">
                {isMidfield ? (
                  "50"
                ) : spotMatch ? (
                  <>
                    <TeamLogo
                      team={
                        teamById(spotMatch[1] === away.abbr ? away.id : home.id) ??
                        (spotMatch[1] === away.abbr ? away : home)
                      }
                      className="size-4"
                    />
                    {spotMatch[2]}
                  </>
                ) : (
                  (spot?.possessionText ?? "50")
                )}
              </span>
            </span>

            <span className="flex items-center gap-1 text-acc font-semibold">
              <span>Drive</span>
              <span>{isAwayPossession ? "→" : "←"}</span>
            </span>
          </div>
        </>
      ) : null}

      {/* Field surface */}
      <div className="relative flex h-14 sm:h-16 w-full select-none overflow-hidden rounded border border-emerald-600/30 bg-[#0e2c1a]">
        {/* Away End Zone */}
        <div
          className="flex w-[10%] shrink-0 items-center justify-center border-r border-emerald-500/30 text-center font-disp text-xs sm:text-sm font-bold uppercase tracking-wider text-white"
          style={{ backgroundColor: `${away.color}cc` }}
        >
          <TeamLogo team={away} className="size-7 sm:size-9 drop-shadow-sm" />
        </div>

        {/* 100-Yard Field */}
        <div className="relative h-full w-[80%] shrink-0">
          <div className="absolute inset-0 flex justify-between pointer-events-none">
            {[10, 20, 30, 40, 50, 40, 30, 20, 10].map((yd, idx) => (
              <div
                key={idx}
                className="relative flex h-full flex-col justify-between border-l border-white/15 px-0.5 text-center"
                style={{ width: "10%" }}
              >
                <span className="font-mono text-[8px] sm:text-[9px] text-white/40">{yd}</span>
                <span className="font-mono text-[8px] sm:text-[9px] text-white/40">{yd}</span>
              </div>
            ))}
          </div>

          {/* 50 Yard Midfield Line */}
          <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-white/35" />

          {!plainField ? (
            <>
              {/* Yellow First Down Line */}
              <div
                className="absolute top-0 z-10 h-full w-[2px] bg-amber-300 drop-shadow-[0_0_4px_rgba(250,204,21,0.9)]"
                style={{ left: `${firstDownYard}%` }}
              >
                <div className="absolute -top-0.5 -translate-x-1/2 rounded bg-amber-400 px-1 font-mono text-[7px] font-bold text-black uppercase">
                  1st
                </div>
              </div>

              {/* Line of Scrimmage */}
              <div
                className="absolute top-0 z-20 h-full w-[2px] drop-shadow-[0_0_6px_rgba(0,0,0,0.9)]"
                style={{
                  left: `${ballYard}%`,
                  backgroundColor: possessingTeam.color ?? "#ffffff",
                }}
              >
                <div
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full p-0.5 shadow-[0_0_8px_rgba(0,0,0,0.8)]"
                  style={{
                    backgroundColor: possessingTeam.color ?? "#38bdf8",
                  }}
                >
                  <FootballIcon isRedZone={spot?.isRedZone} />
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Home End Zone */}
        <div
          className="flex w-[10%] shrink-0 items-center justify-center border-l border-emerald-500/30 text-center font-disp text-xs sm:text-sm font-bold uppercase tracking-wider text-white"
          style={{ backgroundColor: `${home.color}cc` }}
        >
          <TeamLogo team={home} className="size-7 sm:size-9 drop-shadow-sm" />
        </div>
      </div>
    </div>
  );
}

/** Player name cell with ESPN's official NFL headshot. */
function PlayerNameCell({
  line,
  showHeadshot = true,
}: {
  line: BoxScoreLine;
  showHeadshot?: boolean;
}) {
  const league = useLeague();
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {showHeadshot && line.jersey ? (
        <span className="w-5 shrink-0 text-right font-mono text-xs tabular-nums text-mute">
          {line.jersey}
        </span>
      ) : null}
      {showHeadshot && line.playerId ? (
        <img
          src={headshotUrl(league, line.playerId)}
          alt={`${line.name} headshot`}
          loading="lazy"
          className="size-8 shrink-0 rounded-full bg-panel2 object-cover"
          onError={(event) => {
            event.currentTarget.style.visibility = "hidden";
          }}
        />
      ) : null}
      <span className="min-w-0 truncate">
        {line.playerId ? (
          <Link
            to={playerRoute(league)}
            params={{ playerId: line.playerId }}
            className="hover:text-acc"
          >
            {line.name}
          </Link>
        ) : (
          line.name
        )}
      </span>
    </div>
  );
}

/** Detailed quarterback box score: passing production plus rushing and turnovers. */
function QuarterbackStatsTable({ lines }: { lines: BoxScoreLine[] }) {
  const num = (value: string | undefined) => {
    const n = Number(String(value ?? "").replace(/,/g, ""));
    return Number.isFinite(n) ? n : 0;
  };
  const columns = [
    ["C/ATT", "Completions / attempts"],
    ["PYDS", "Passing yards"],
    ["PYAC", "Passing yards after catch"],
    ["PTD", "Passing touchdowns"],
    ["INT", "Interceptions thrown"],
    ["CAR", "Rushing attempts"],
    ["RUYDS", "Rushing yards"],
    ["RUTD", "Rushing touchdowns"],
    ["SACK", "Sacks taken"],
    ["FL", "Fumbles lost"],
  ] as const;
  const rowFor = (line: BoxScoreLine) => {
    const st = line.stats;
    const pair = String(st?.["completions/passingAttempts"] ?? "").match(/(\d+)\s*[-/]\s*(\d+)/);
    const completions = pair ? Number(pair[1]) : num(st?.completions);
    const attempts = pair ? Number(pair[2]) : num(st?.passingAttempts);
    return [
      st?.["completions/passingAttempts"] ?? `${completions}/${attempts}`,
      st?.passingYards !== undefined ? num(st.passingYards) : 0,
      st?.yardsAfterCatch !== undefined
        ? num(st.yardsAfterCatch)
        : st?.passingYardsAfterCatch !== undefined
          ? num(st.passingYardsAfterCatch)
          : st?.pyac !== undefined
            ? num(st.pyac)
            : 0,
      st?.passingTouchdowns !== undefined ? num(st.passingTouchdowns) : 0,
      st?.interceptions !== undefined ? num(st.interceptions) : 0,
      st?.rushingAttempts !== undefined ? num(st.rushingAttempts) : 0,
      st?.rushingYards !== undefined ? num(st.rushingYards) : 0,
      st?.rushingTouchdowns !== undefined ? num(st.rushingTouchdowns) : 0,
      st?.sacks !== undefined
        ? num(st.sacks)
        : st?.sacksTaken !== undefined
          ? num(st.sacksTaken)
          : st?.["sacks-sackedYards"] !== undefined
            ? Number(String(st["sacks-sackedYards"]).match(/^\s*(\d+)/)?.[1] ?? 0)
            : 0,
      st?.fumblesLost !== undefined ? num(st.fumblesLost) : 0,
    ] as const;
  };
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">QB</th>
            {columns.map(([abbr, title]) => (
              <th key={abbr} title={title} className="px-2 py-2 text-right font-normal">
                {abbr}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {lines.map((line, idx) => (
            <tr key={`${line.name}-${idx}`} className="hover:bg-line/5">
              <td className="max-w-[220px] px-4 py-2.5 font-medium">
                <PlayerNameCell line={line} />
              </td>
              {rowFor(line).map((value, i) => (
                <td
                  key={columns[i][0]}
                  className="px-2 py-2.5 text-right font-mono text-xs tabular-nums text-mute"
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Detailed running back box score: totals plus rushing and receiving splits. */
function RunningBackStatsTable({ lines }: { lines: BoxScoreLine[] }) {
  const num = (value: string | undefined) => {
    const n = Number(String(value ?? "").replace(/,/g, ""));
    return Number.isFinite(n) ? n : 0;
  };
  const columns = [
    ["YDS", "Total yards (rushing + receiving)"],
    ["TD", "Total touchdowns"],
    ["CAR", "Rushing attempts"],
    ["RUYDS", "Rushing yards"],
    ["RUTD", "Rushing touchdowns"],
    ["RULNG", "Longest rush"],
    ["REC", "Receptions"],
    ["REYDS", "Receiving yards"],
    ["YAC", "Yards after catch"],
    ["RETD", "Receiving touchdowns"],
    ["RELNG", "Longest reception"],
    ["TGT", "Targets"],
    ["FL", "Fumbles lost"],
  ] as const;
  const rowFor = (line: BoxScoreLine) => {
    const st = line.stats;
    // Older data without raw stats: read what we can from the text stat line.
    const text = line.statLine;
    const fromText = (pattern: RegExp) => Number(text.match(pattern)?.[1]?.replace(/,/g, "") ?? 0);
    const car = st ? num(st.rushingAttempts) : fromText(/(\d+)\s+car\b/i);
    const ruYds = st ? num(st.rushingYards) : fromText(/\bcar\b\s*,?\s*(-?[0-9,]+)\s+yds/i);
    const ruTd = st ? num(st.rushingTouchdowns) : fromText(/\bcar\b[^·]*?(\d+)\s+TD/i);
    const rec = st ? num(st.receptions) : fromText(/(\d+)\s+rec\b/i);
    const reYds = st ? num(st.receivingYards) : fromText(/\brec\b\s*,?\s*(-?[0-9,]+)\s+yds/i);
    const reTd = st ? num(st.receivingTouchdowns) : fromText(/\brec\b[^·]*?(\d+)\s+TD/i);
    const yac = st?.yardsAfterCatch;
    return [
      ruYds + reYds,
      ruTd + reTd,
      car,
      ruYds,
      ruTd,
      st ? num(st.longRushing) : 0,
      rec,
      reYds,
      yac !== undefined ? num(yac) : 0,
      reTd,
      st ? num(st.longReception) : 0,
      st ? num(st.receivingTargets) : 0,
      st ? num(st.fumblesLost) : 0,
    ] as const;
  };
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">RB</th>
            {columns.map(([abbr, title]) => (
              <th key={abbr} title={title} className="px-2 py-2 text-right font-normal">
                {abbr}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {lines.map((line, idx) => (
            <tr key={`${line.name}-${idx}`} className="hover:bg-line/5">
              <td className="max-w-[220px] px-4 py-2.5 font-medium">
                <PlayerNameCell line={line} />
              </td>
              {rowFor(line).map((value, i) => (
                <td
                  key={columns[i][0]}
                  className="px-2 py-2.5 text-right font-mono text-xs tabular-nums text-mute"
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MarketSpreadLabel({ spread, away, home }: { spread: string; away: Team; home: Team }) {
  const match = parseSpread(spread);
  if (!match) return <span>{spread || "—"}</span>;
  const team = spreadFavorite(match[0], away, home);
  if (!team) return <span>{spread}</span>;
  const points = Number(match[1]);
  const formatted = points === 0 ? "PK" : `${points > 0 ? "+" : ""}${points}`;
  return (
    <span className="inline-flex items-center gap-1.5">
      <TeamLogo team={team} className="size-5" />
      <span>{formatted}</span>
    </span>
  );
}

/** Detailed receiving box score: receiving totals first, then rushing splits. */
function ReceivingStatsTable({ lines, title }: { lines: BoxScoreLine[]; title: string }) {
  const num = (value: string | undefined) => {
    const n = Number(String(value ?? "").replace(/,/g, ""));
    return Number.isFinite(n) ? n : 0;
  };
  const columns = [
    ["YDS", "Total yards (receiving + rushing)"],
    ["TD", "Total touchdowns"],
    ["REC", "Receptions"],
    ["REYDS", "Receiving yards"],
    ["YAC", "Yards after catch"],
    ["RETD", "Receiving touchdowns"],
    ["RELNG", "Longest reception"],
    ["TGT", "Targets"],
    ["CAR", "Rushing attempts"],
    ["RUYDS", "Rushing yards"],
    ["RUTD", "Rushing touchdowns"],
    ["FL", "Fumbles lost"],
  ] as const;
  const rowFor = (line: BoxScoreLine) => {
    const st = line.stats;
    const rec = num(st?.receptions);
    const reYds = num(st?.receivingYards);
    const reTd = num(st?.receivingTouchdowns);
    const car = num(st?.rushingAttempts);
    const ruYds = num(st?.rushingYards);
    const ruTd = num(st?.rushingTouchdowns);
    return [
      reYds + ruYds,
      reTd + ruTd,
      rec,
      reYds,
      st?.yardsAfterCatch !== undefined ? num(st.yardsAfterCatch) : 0,
      reTd,
      st?.longReception !== undefined ? num(st.longReception) : 0,
      st?.receivingTargets !== undefined ? num(st.receivingTargets) : 0,
      car,
      ruYds,
      ruTd,
      st?.fumblesLost !== undefined ? num(st.fumblesLost) : 0,
    ] as const;
  };
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">{title}</th>
            {columns.map(([abbr, title]) => (
              <th key={abbr} title={title} className="px-2 py-2 text-right font-normal">
                {abbr}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {lines.map((line, idx) => (
            <tr key={`${line.name}-${idx}`} className="hover:bg-line/5">
              <td className="max-w-[220px] px-4 py-2.5 font-medium">
                <PlayerNameCell line={line} />
              </td>
              {rowFor(line).map((value, i) => (
                <td
                  key={columns[i][0]}
                  className="px-2 py-2.5 text-right font-mono text-xs tabular-nums text-mute"
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The full game page (score box, field, tabs for gamecast / stats / markets / props /
 * information), shared by NFL games (/games/espn-<id>) and college games (/cfb/games/cfb-<id>).
 */
export function GameDetail({ gameId }: { gameId: string }) {
  const league = useLeague();
  // College games keep their "cfb-" prefix so the server reads the college feed.
  const college = isCollegeId(gameId);
  const eventId = gameId.replace(/^espn-/, "");

  const queryClient = useQueryClient();
  const { data: game, isLoading } = useQuery({
    queryKey: ["nfl-game", eventId],

    queryFn: async () =>
      keepEarlyPlays(
        queryClient.getQueryData<Game | null>(["nfl-game", eventId]),
        await getLiveGame({ data: { eventId } }),
      ),

    enabled: Boolean(eventId),

    /*
     * Live games update frequently.
     * Upcoming games refresh every five minutes so newly released
     * betting lines can unlock the weather card automatically.
     */
    refetchInterval: (query) => {
      const currentGame = query.state.data;

      if (currentGame?.status === "live") {
        return 3500;
      }

      if (currentGame?.status === "scheduled") {
        return 5 * 60 * 1000;
      }

      return false;
    },

    staleTime: 2000,
    retry: 2,
  });

  // ESPN has nothing on this game: our own saved result, if it's from a past season
  const { data: savedGame, isLoading: savedLoading } = useQuery({
    queryKey: ["past-football-game", gameId],
    queryFn: async () =>
      (await (college ? findPastCfbGame(gameId) : findPastNflGame(gameId))) ?? null,
    enabled: !isLoading && !game,
    staleTime: Infinity,
  });

  const { data: seasonAverages } = useQuery({
    queryKey: ["team-season-averages", game?.awayTeamId, game?.homeTeamId],
    queryFn: () =>
      getTeamSeasonAverages({
        data: { awayTeamId: game!.awayTeamId, homeTeamId: game!.homeTeamId },
      }),
    enabled: Boolean(game?.status === "scheduled" && game.awayTeamId && game.homeTeamId),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  /*
   * Weather:
   *
   * scheduled → forecast weather, but only after both spread and total exist
   * live      → current stadium weather
   * final     → historical weather at game time
   */
  const weatherQuery = useQuery({
    queryKey: ["weather", game?.id, game?.status, game?.kickoffIso],

    queryFn: async () => {
      /*
       * Pass the actual ESPN kickoff time directly.
       * The weather server does not need a second ESPN request
       * just to determine the game time.
       */
      return getGameWeather({
        data: {
          gameId: game!.id,
          homeTeamId: game!.homeTeamId,
          venue: game?.venue,
          status: game?.status ?? "scheduled",
          gameTime: game!.kickoffIso,
        },
      });
    },

    // College: home stadiums only (neutral-site locations aren't on file).
    enabled: Boolean(
      !(college && game?.neutralSite) &&
      game?.id &&
      game?.homeTeamId &&
      game?.kickoffIso &&
      (game.status !== "scheduled" ||
        (typeof game.spread === "string" &&
          game.spread.trim().length > 0 &&
          !["—", "-", "N/A", "NA"].includes(game.spread.trim().toUpperCase()) &&
          typeof game.total === "number" &&
          game.total > 0)),
    ),

    /*
     * Upcoming/live weather refreshes every 12 minutes.
     * Completed-game weather never refreshes.
     */
    refetchInterval:
      game?.status === "live" || game?.status === "scheduled" ? 12 * 60 * 1000 : false,

    retry: 1,
  });

  const [selectedTeam, setSelectedTeam] = useState<"away" | "home">("away");

  const [selectedTeamTab, setSelectedTeamTab] = useState<"offense" | "defense">("offense");
  const [activeGameTab, setActiveGameTab] = useState<
    "gamecast" | "stats" | "markets" | "props" | "information"
  >("gamecast");

  // Markets tab: the model / probabilities, or every book's lines (NFL)
  const [marketsView, setMarketsView] = useState<"model" | "lines">("model");
  const [activeMarketTab, setActiveMarketTab] = useState<"moneyline" | "cover" | "total">(
    "moneyline",
  );

  // College ★ best bets need the whole schedule (each team's previous game).
  const cfbSchedule = useCfbSchedule(false, college);
  const cfbPrior = useCfbPriorSeason(college);
  const cfbPicks = useMemo(
    () =>
      college ? cfbBestBets(cfbSchedule.games, cfbPrior).filter((p) => p.game.id === gameId) : [],
    [college, cfbSchedule.games, cfbPrior, gameId],
  );

  // NFL ★ best bets (the live log plus any rule firing now) and the prop leads being tracked
  const nflBets = useNflBets(gameId, game?.status === "scheduled", !college);
  const nflLeads = useLeadBets("nfl", gameId.replace(/^espn-/, ""), !college);
  const nflProps = useNflPropBets(game, !college);
  const nflAll = useWithBackfill(
    "nfl",
    gameId.replace(/^espn-/, ""),
    !college && game?.status === "final",
    useMemo(() => [...nflBets, ...nflProps, ...nflLeads], [nflBets, nflProps, nflLeads]),
  );
  const cfbProps = useCfbPropBets(gameId.replace(/^cfb-/, ""), college);
  const cfbBig = useFavoriteGameBets(college && game ? game : undefined);

  // Hooks must run on every render, so this sits above the loading / missing-game early returns.
  const lastPlay = game?.playByPlay?.[0]?.text;
  const runningClock = useRunningGameClock({
    clock: game?.clock,
    status: game?.status ?? "scheduled",
    lastPlayText: lastPlay,
  });

  if (isLoading || savedLoading) {
    return <PageTitle eyebrow="ESPN" title="Loading game…" />;
  }
  if (!game && savedGame) {
    return (
      <>
        <PageTitle eyebrow={savedGame.date} title="Final score" />
        {/* the card is a link, so it needs a grid to fill the width */}
        <div className="grid">
          <GameCard game={savedGame} />
        </div>
        <p className="mt-3 text-sm text-mute">
          Our saved result. ESPN isn't giving us the plays or stats for this game right now.
        </p>
      </>
    );
  }

  if (!game) {
    return (
      <PageTitle
        eyebrow="2026 Season · ESPN"
        title="Game unavailable"
        aside={<span className="label-mono">ESPN detail feed not reachable</span>}
      />
    );
  }

  // College teams travel with the game (the site has no built-in college team list).
  registerTeams(game.teamRefs);
  const away = teamById(game.awayTeamId);
  const home = teamById(game.homeTeamId);

  const score = gameScore(game);

  if (!away || !home) return null;

  // Local user kickoff formatting
  const localKickoff = game.kickoffIso
    ? `${new Date(game.kickoffIso).toLocaleDateString(
        [],
        isFarOff(game.kickoffIso) ? { month: "short", day: "numeric" } : { weekday: "short" },
      )} ${new Date(game.kickoffIso).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      })}`
    : (game.kickoff ?? "").replace(/\s*(ET|EDT|EST)$/i, "");

  const localTime = game.kickoffIso
    ? new Date(game.kickoffIso).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      })
    : (game.time ?? "").replace(/\s*(ET|EDT|EST)$/i, "");

  // Offense vs Defense filtering
  const isOffense = (line: BoxScoreLine) =>
    line.category
      ? line.category === "offense"
      : ["QB", "RB", "FB", "WR", "TE", "K", "PASSING", "RUSHING", "RECEIVING"].includes(
          line.position.toUpperCase(),
        );

  const awayLines = game.boxScore.filter((l) => l.teamId === away.id);

  const homeLines = game.boxScore.filter((l) => l.teamId === home.id);

  const awayOffense = awayLines.filter(isOffense);
  const awayDefense = awayLines.filter((l) => !isOffense(l));

  const homeOffense = homeLines.filter(isOffense);
  const homeDefense = homeLines.filter((l) => !isOffense(l));

  const selectedTeamLines =
    selectedTeam === "away"
      ? selectedTeamTab === "offense"
        ? awayOffense
        : awayDefense
      : selectedTeamTab === "offense"
        ? homeOffense
        : homeDefense;

  // Quarterbacks, running backs, wide receivers, and tight ends get detailed tables; other positions keep the single stat line.
  const qbLines =
    selectedTeamTab === "offense"
      ? selectedTeamLines.filter((l) => l.position.toUpperCase() === "QB")
      : [];
  const rbLines =
    selectedTeamTab === "offense"
      ? selectedTeamLines.filter((l) => l.position.toUpperCase() === "RB")
      : [];
  const wrLines =
    selectedTeamTab === "offense"
      ? selectedTeamLines.filter((l) => l.position.toUpperCase() === "WR")
      : [];
  const teLines =
    selectedTeamTab === "offense"
      ? selectedTeamLines.filter((l) => l.position.toUpperCase() === "TE")
      : [];
  const kickerLines =
    selectedTeamTab === "offense"
      ? selectedTeamLines.filter((l) => l.position.toUpperCase() === "K")
      : [];
  const punterLines =
    selectedTeamTab === "offense"
      ? selectedTeamLines.filter((l) => l.position.toUpperCase() === "P")
      : [];
  const detailedLines = [
    ...qbLines,
    ...rbLines,
    ...wrLines,
    ...teLines,
    ...kickerLines,
    ...punterLines,
  ];
  const abbreviatePosition = (position: string | undefined) => {
    const value = (position ?? "").trim();
    const normalized = value
      .toUpperCase()
      .replace(/[._-]+/g, " ")
      .replace(/\s+/g, " ");
    const abbreviations: Record<string, string> = {
      QUARTERBACK: "QB",
      "RUNNING BACK": "RB",
      HALFBACK: "HB",
      FULLBACK: "FB",
      "WIDE RECEIVER": "WR",
      "TIGHT END": "TE",
      "OFFENSIVE TACKLE": "OT",
      "OFFENSIVE GUARD": "OG",
      CENTER: "C",
      "OFFENSIVE LINE": "OL",
      PK: "K",
      KICKER: "K",
      PLACEKICKER: "K",
      P: "P",
      PUNTER: "P",
      "LONG SNAPPER": "LS",
      "RETURN SPECIALIST": "RS",
      "DEFENSIVE END": "DE",
      "DEFENSIVE TACKLE": "DT",
      LINEBACKER: "LB",
      CORNERBACK: "CB",
      SAFETY: "S",
      "DEFENSIVE BACK": "DB",
    };
    return abbreviations[normalized] ?? value.toUpperCase();
  };
  const otherLines = selectedTeamLines.filter((l) => !detailedLines.includes(l));
  const defensePositionOrder = [
    "DE",
    "DT",
    "NT",
    "DL",
    "EDGE",
    "OLB",
    "ILB",
    "LB",
    "CB",
    "S",
    "FS",
    "SS",
    "DB",
    "K",
    "P",
    "LS",
    "ATH",
  ];
  const defensePositionGroups =
    selectedTeamTab === "defense"
      ? [...new Set(otherLines.map((line) => line.position?.trim() || "DEF"))]
          .sort((a, b) => {
            const ai = defensePositionOrder.indexOf(a.toUpperCase());
            const bi = defensePositionOrder.indexOf(b.toUpperCase());
            if (ai === -1 && bi === -1) return a.localeCompare(b);
            if (ai === -1) return 1;
            if (bi === -1) return -1;
            return ai - bi;
          })
          .map((position) => ({
            position,
            lines: otherLines.filter((line) => (line.position?.trim() || "DEF") === position),
          }))
      : [];

  const selectedTeamData = selectedTeam === "away" ? away : home;

  return (
    <>
      {/* Traditional NFL Score Box */}
      <Panel className="p-4 sm:p-6">
        {college ? (
          <>
            <TitleGameBanner note={game.note} />
            <BowlBanner note={game.note} kickoff={game.kickoffIso} />
          </>
        ) : (
          <NflRoundBanner game={game} home={home} />
        )}
        {(() => {
          const possessingTeam =
            game.possession === "away" ? away : game.possession === "home" ? home : null;

          const isHalftime =
            game.clock === "Halftime" || Boolean(game.clock?.toLowerCase().includes("half"));

          const isOT =
            (game.quarters?.away?.length ?? 0) > 4 ||
            (game.quarters?.home?.length ?? 0) > 4 ||
            Boolean(game.clock?.toUpperCase().includes("OT"));

          const isFinal = game.status === "final";

          const awayWon = isFinal && score.away > score.home;

          const homeWon = isFinal && score.home > score.away;

          return (
            // equal sides, so VS / FINAL sits under the bowl logo however long each record is
            <div className="mx-auto grid max-w-2xl grid-cols-[1fr_auto_1fr] items-center">
              {/* Away Team */}
              <div
                className={`flex items-center gap-3 sm:gap-6 ${
                  game.status === "scheduled" ? "justify-center" : "justify-start"
                }`}
              >
                {game.status === "live" && game.timeouts ? (
                  <TimeoutDots remaining={game.timeouts.away} />
                ) : null}
                {isOpenSide(away.id) ? (
                  // TBD where the other side's logo is, with its record line left blank
                  <span className="flex flex-col items-center gap-1">
                    <span className="flex h-10 items-center sm:h-14">
                      <OpenSide from={game.from?.away} className="text-lg sm:text-2xl" />
                    </span>
                    <span aria-hidden className="text-xs">
                      &nbsp;
                    </span>
                  </span>
                ) : (
                  <Link
                    to={teamRoute(away.id)}
                    params={{ teamId: away.id }}
                    className="group flex flex-col items-center gap-1 text-center"
                  >
                    <TeamLogo
                      team={away}
                      className="size-10 sm:size-14 transition-transform group-hover:scale-105"
                    />

                    <span className="font-mono text-xs text-mute group-hover:text-acc">
                      {game.awayRank ? `#${game.awayRank} · ` : ""}
                      {game.awayRecord ?? (college ? `${away.record.w}-${away.record.l}` : "")}
                    </span>
                  </Link>
                )}

                {game.status !== "scheduled" ? (
                  <span
                    className={`font-mono text-3xl sm:text-5xl font-bold tabular-nums ${
                      awayWon ? "text-acc" : ""
                    }`}
                  >
                    {score.away}
                  </span>
                ) : null}
              </div>

              {/* Center Status Box */}
              <div className="flex flex-col items-center justify-center px-2 text-center">
                {game.status === "live" ? (
                  <div className="flex flex-col items-center gap-1.5">
                    {game.downDistance && !isHalftime ? (
                      <span
                        className="rounded px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider uppercase text-black"
                        style={{
                          backgroundColor: possessingTeam?.color ?? "#38bdf8",
                        }}
                      >
                        {game.downDistance}
                      </span>
                    ) : null}

                    <span className="flex items-center gap-1.5 font-mono text-xs sm:text-sm font-semibold tracking-wider text-emerald-400">
                      <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
                      {runningClock || "Live"}
                    </span>

                    {isHalftime && game.drives?.length
                      ? (() => {
                          // The team that received the opening kickoff (first drive)
                          // kicks off, so the other team starts the 2nd half with the ball.
                          const firstDriveTeamId = game.drives[0]?.teamId;
                          const secondHalfTeam =
                            firstDriveTeamId === away.id
                              ? home
                              : firstDriveTeamId === home.id
                                ? away
                                : null;
                          return secondHalfTeam ? (
                            <span className="flex items-center gap-1.5 font-mono text-[11px] text-mute">
                              <TeamLogo team={secondHalfTeam} className="size-4" />
                              <span>starts with ball in 2nd half</span>
                            </span>
                          ) : null;
                        })()
                      : null}
                  </div>
                ) : game.status === "final" ? (
                  <div className="flex flex-col items-center">
                    <span className="font-disp text-lg sm:text-xl font-bold tracking-wider text-acc">
                      {isOT ? "FINAL/OT" : "FINAL"}
                    </span>

                    <span className="font-mono text-[11px] text-mute">{game.date}</span>
                    <GameLocation game={game} />
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <span className="font-disp text-base sm:text-lg font-bold tracking-wider text-mute">
                      VS
                    </span>

                    <span className="font-mono text-[11px] text-mute">
                      {timeTbd(game)
                        ? "Time TBD"
                        : game.kickoffIso && isFarOff(game.kickoffIso)
                          ? localKickoff
                          : localTime || game.date}
                    </span>
                    <GameLocation game={game} />
                    {game.titleRace ? (
                      <div className="max-w-[16rem] text-center">
                        <TitleRaceLine race={game.titleRace} />
                      </div>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Home Team */}
              <div
                className={`flex items-center gap-3 sm:gap-6 ${
                  game.status === "scheduled" ? "justify-center" : "justify-end"
                }`}
              >
                {game.status !== "scheduled" ? (
                  <span
                    className={`font-mono text-3xl sm:text-5xl font-bold tabular-nums ${
                      homeWon ? "text-acc" : ""
                    }`}
                  >
                    {score.home}
                  </span>
                ) : null}

                {isOpenSide(home.id) ? (
                  // TBD where the other side's logo is, with its record line left blank
                  <span className="flex flex-col items-center gap-1">
                    <span className="flex h-10 items-center sm:h-14">
                      <OpenSide from={game.from?.home} className="text-lg sm:text-2xl" />
                    </span>
                    <span aria-hidden className="text-xs">
                      &nbsp;
                    </span>
                  </span>
                ) : (
                  <Link
                    to={teamRoute(home.id)}
                    params={{ teamId: home.id }}
                    className="group flex flex-col items-center gap-1 text-center"
                  >
                    <TeamLogo
                      team={home}
                      className="size-10 sm:size-14 transition-transform group-hover:scale-105"
                    />

                    <span className="font-mono text-xs text-mute group-hover:text-acc">
                      {game.homeRank ? `#${game.homeRank} · ` : ""}
                      {game.homeRecord ?? (college ? `${home.record.w}-${home.record.l}` : "")}
                    </span>
                  </Link>
                )}
                {game.status === "live" && game.timeouts ? (
                  <TimeoutDots remaining={game.timeouts.home} />
                ) : null}
              </div>
            </div>
          );
        })()}

        {/* Live Field Track */}
        <LiveFieldTrack game={game} away={away} home={home} />

        {/* Live spread and total line (the books' main line when ESPN posts none, e.g. many bowls) */}
        <ScoreBoxLines
          game={game}
          away={away}
          home={home}
          league={league === "nfl" ? "nfl" : "cfb"}
        />
      </Panel>

      <GameBestBets
        bets={college ? [...cfbGameBets(cfbPicks), ...cfbBig, ...cfbProps] : nflAll}
        game={{
          league: college ? "cfb" : "nfl",
          when: game.kickoffIso,
          home: { abbr: home.abbr, name: fullName(home) },
          away: { abbr: away.abbr, name: fullName(away) },
          odds: footballQuote(game),
        }}
        status={game.status}
        stat={footballStat(game.boxScore ?? [])}
        missing={missingFrom(game.boxScore ?? [])}
        logo={(abbr) => {
          const t = [away, home].find((x) => x?.abbr === abbr);
          return t ? <TeamLogo team={t} className="size-4 shrink-0" /> : null;
        }}
      />

      {game.status === "live" ? <PlayByPlay plays={game.playByPlay ?? []} game={game} /> : null}

      {showGameStatistics(game.status) ? (
        <>
          {showGameStatistics(game.status) ? (
            <nav
              className={`mt-6 grid border-b border-line/15 grid-cols-5`}
              aria-label="Game details tabs"
            >
              {(
                [
                  ["gamecast", "Gamecast"],
                  ["stats", "Stats"],
                  ["markets", "Markets"],
                  ["props", "Props"],
                  ["information", "Information"],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveGameTab(tab)}
                  aria-pressed={activeGameTab === tab}
                  className={`min-w-0 border-b-2 px-0.5 py-3 font-disp text-[11px] font-semibold uppercase tracking-normal sm:px-3 sm:text-sm sm:tracking-wider transition-colors ${activeGameTab === tab ? "border-acc text-foreground" : "border-transparent text-mute hover:text-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </nav>
          ) : null}
          {/* Tab content only appears once the game is live or finished. */}
          {activeGameTab === "information" ? (
            <section className="mt-6">
              <GameInformation game={game} away={away} home={home} weather={weatherQuery.data} />
            </section>
          ) : game.status !== "scheduled" ? (
            <>
              <div>
                <div className="mt-6 grid gap-6 lg:grid-cols-12">
                  <Panel
                    className={`lg:col-span-5 ${showGameStatistics(game.status) && activeGameTab !== "gamecast" ? "hidden" : ""}`}
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
                        Box score
                      </h2>

                      <span className="label-mono">scoring</span>
                    </div>

                    <div className="mt-3">
                      <LineScore game={game} />
                    </div>
                  </Panel>

                  <Panel
                    className={`lg:col-span-7 ${showGameStatistics(game.status) && activeGameTab !== "stats" ? "hidden" : ""}`}
                  >
                    <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
                      Team statistics
                    </h2>

                    <div className="mt-4">
                      <StatComparison game={game} />
                    </div>
                  </Panel>
                </div>
              </div>

              {showGameStatistics(game.status) && activeGameTab === "gamecast" ? (
                <section className="mt-6">
                  <Panel padded={false}>
                    <div className="border-b border-line/10 px-4 py-3">
                      <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
                        Game leaders
                      </h2>
                      <p className="label-mono mt-1">Top individual performance for each team</p>
                    </div>
                    <div className="px-3 sm:px-5">
                      <div className="grid grid-cols-[minmax(0,1fr)_80px_minmax(0,1fr)] items-center gap-2 border-b border-line/10 py-3 text-[10px] font-mono uppercase tracking-wider text-faint sm:grid-cols-[minmax(0,1fr)_160px_minmax(0,1fr)]">
                        <div className="flex items-center gap-2">
                          <TeamLogo team={away} className="size-5" />
                          <span>{teamShort(away)}</span>
                        </div>
                        <div className="text-center">Category</div>
                        <div className="flex items-center justify-end gap-2 text-right">
                          <span>{teamShort(home)}</span>
                          <TeamLogo team={home} className="size-5" />
                        </div>
                      </div>
                      <div className="divide-y divide-line/10">
                        {(
                          [
                            {
                              label: "Passing yards",
                              // Only use the yards attached to a completions/attempts passing line.
                              // Some ESPN box-score lines append rushing stats for the same QB.
                              pattern: /^\s*\d+\s*\/\s*\d+\s*,?\s*([0-9,]+)\s+yds/i,
                              matches: (line: BoxScoreLine) =>
                                /^\s*\d+\s*\/\s*\d+\b/.test(line.statLine),
                              suffix: " yds",
                            },
                            {
                              label: "Rushing yards",
                              // Capture the yardage immediately after the carries count, not the
                              // first "yds" in a combined passing-and-rushing stat line.
                              pattern: /\b\d+\s+car\b\s*,?\s*([0-9,]+)\s+yds/i,
                              matches: (line: BoxScoreLine) => /\b\d+\s+car\b/i.test(line.statLine),
                              suffix: " yds",
                            },
                            {
                              label: "Receiving yards",
                              pattern: /\b\d+\s+rec\b\s*,?\s*([0-9,]+)\s+yds/i,
                              matches: (line: BoxScoreLine) => /\b\d+\s+rec\b/i.test(line.statLine),
                              suffix: " yds",
                            },
                            {
                              label: "Sacks",
                              pattern: /([0-9]+(?:\.[0-9])?) sck/i,
                              matches: (line: BoxScoreLine) =>
                                line.category === "defense" ||
                                line.position.toUpperCase() === "DEF",
                              suffix: "",
                            },
                            {
                              label: "Tackles",
                              pattern: /([0-9]+) tkl/i,
                              matches: (line: BoxScoreLine) =>
                                line.category === "defense" ||
                                line.position.toUpperCase() === "DEF",
                              suffix: "",
                            },
                          ] as const
                        ).map((leader) => {
                          const getTop = (teamId: string) =>
                            game.boxScore
                              .filter((line) => line.teamId === teamId && leader.matches(line))
                              .map((line) => ({
                                line,
                                value: Number(
                                  line.statLine.match(leader.pattern)?.[1]?.replace(/,/g, "") ?? -1,
                                ),
                              }))
                              .filter((item) => Number.isFinite(item.value) && item.value > 0)
                              .sort((a, b) => b.value - a.value)[0];
                          const awayLeader = getTop(away.id);
                          const homeLeader = getTop(home.id);
                          const playerCell = (
                            leaderData: ReturnType<typeof getTop>,
                            side: "away" | "home",
                          ) => {
                            const isHome = side === "home";
                            const alignment = isHome
                              ? "justify-end text-right"
                              : "justify-start text-left";
                            if (!leaderData) return <div className="py-4" aria-hidden="true" />;
                            const playerContent = (
                              <>
                                <div
                                  className={`flex min-w-0 flex-col gap-1.5 sm:items-center sm:gap-2.5 ${isHome ? "items-end sm:flex-row-reverse" : "items-start sm:flex-row"}`}
                                >
                                  <img
                                    src={headshotUrl(league, leaderData.line.playerId ?? "")}
                                    alt=""
                                    loading="lazy"
                                    className="size-11 shrink-0 rounded-full bg-line/10 object-cover ring-1 ring-line/15 sm:size-12"
                                    onError={(event) => {
                                      event.currentTarget.style.visibility = "hidden";
                                    }}
                                  />
                                  <div className={`min-w-0 ${isHome ? "text-right" : "text-left"}`}>
                                    <div className="text-sm font-semibold leading-tight text-foreground break-words group-hover:text-acc">
                                      {leaderData.line.name}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-mute">
                                      {leaderData.line.position}
                                    </div>
                                    <div className="mt-1 font-mono text-sm font-bold tabular-nums text-acc">
                                      {leaderData.value}
                                      {leader.suffix}
                                    </div>
                                  </div>
                                </div>
                              </>
                            );
                            return (
                              <div className={`flex min-w-0 items-center py-3 ${alignment}`}>
                                {leaderData.line.playerId ? (
                                  <Link
                                    to={playerRoute(league)}
                                    params={{ playerId: leaderData.line.playerId }}
                                    className="group block min-w-0 rounded-md p-1 transition-colors hover:bg-line/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc"
                                  >
                                    {playerContent}
                                  </Link>
                                ) : (
                                  <div className="min-w-0 p-1">{playerContent}</div>
                                )}
                              </div>
                            );
                          };
                          // Hide the entire category when neither team has a positive stat value.
                          if (!awayLeader && !homeLeader) return null;
                          return (
                            <div
                              key={leader.label}
                              className="grid grid-cols-[minmax(0,1fr)_80px_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_160px_minmax(0,1fr)]"
                            >
                              {playerCell(awayLeader, "away")}
                              <div className="px-1 text-center">
                                <div className="text-[11px] font-semibold uppercase leading-tight tracking-wide text-mute sm:text-xs">
                                  {leader.label}
                                </div>
                              </div>
                              {playerCell(homeLeader, "home")}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </Panel>
                </section>
              ) : null}

              {/* Drive by drive */}
              <section
                className={`mt-6 ${showGameStatistics(game.status) && activeGameTab !== "gamecast" ? "hidden" : ""}`}
              >
                <Panel padded={false}>
                  <div className="flex items-center justify-between border-b border-line/10 px-4 py-3">
                    <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
                      Drive by drive
                    </h2>

                    <span className="label-mono">{game.drives.length} drives</span>
                  </div>

                  {game.drives.length === 0 ? (
                    <p className="px-4 py-6 font-mono text-[11px] uppercase tracking-wider text-faint">
                      Drives populate once the game is played.
                    </p>
                  ) : (
                    <DriveTable game={game} />
                  )}
                </Panel>
              </section>

              {/* Team selector + player statistics */}
              <section
                className={`mt-6 ${showGameStatistics(game.status) && activeGameTab !== "stats" ? "hidden" : ""}`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
                    Player statistics
                  </h2>

                  <span className="label-mono">box score</span>
                </div>

                <Panel padded={false}>
                  {/* Team tabs */}
                  <div className="grid grid-cols-2 border-b border-line/10">
                    <button
                      type="button"
                      onClick={() => setSelectedTeam("away")}
                      className={`flex items-center justify-center gap-2 border-r border-line/10 px-4 py-3 font-disp text-sm font-semibold uppercase tracking-tight transition-colors ${
                        selectedTeam === "away"
                          ? "bg-acc/10 text-foreground shadow-[inset_0_-2px_0_var(--accent)]"
                          : "text-mute hover:bg-line/5 hover:text-foreground"
                      }`}
                    >
                      <TeamLogo team={away} className="size-6" />

                      <span>{teamShort(away)}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedTeam("home")}
                      className={`flex items-center justify-center gap-2 px-4 py-3 font-disp text-sm font-semibold uppercase tracking-tight transition-colors ${
                        selectedTeam === "home"
                          ? "bg-acc/10 text-foreground shadow-[inset_0_-2px_0_var(--accent)]"
                          : "text-mute hover:bg-line/5 hover:text-foreground"
                      }`}
                    >
                      <TeamLogo team={home} className="size-6" />

                      <span>{teamShort(home)}</span>
                    </button>
                  </div>

                  {/* Offense / Defense tabs */}
                  <div className="flex items-center justify-between gap-3 border-b border-line/10 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <TeamLogo team={selectedTeamData} className="size-5" />

                      <span className="font-disp text-base font-semibold uppercase tracking-tight">
                        {teamShort(selectedTeamData)}
                      </span>
                    </div>

                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedTeamTab("offense")}
                        className={`rounded-md px-3 py-1 font-mono text-xs font-medium transition-colors ${
                          selectedTeamTab === "offense"
                            ? "bg-acc text-black font-semibold"
                            : "bg-panel2 text-mute hover:bg-line/10 hover:text-foreground"
                        }`}
                      >
                        Offense ({selectedTeam === "away" ? awayOffense.length : homeOffense.length}
                        )
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedTeamTab("defense")}
                        className={`rounded-md px-3 py-1 font-mono text-xs font-medium transition-colors ${
                          selectedTeamTab === "defense"
                            ? "bg-acc text-black font-semibold"
                            : "bg-panel2 text-mute hover:bg-line/10 hover:text-foreground"
                        }`}
                      >
                        Defense ({selectedTeam === "away" ? awayDefense.length : homeDefense.length}
                        )
                      </button>
                    </div>
                  </div>

                  {selectedTeamLines.length === 0 ? (
                    <p className="px-4 py-8 text-center font-mono text-xs uppercase tracking-wider text-faint">
                      No {selectedTeamTab} stats recorded
                    </p>
                  ) : (
                    <>
                      {qbLines.length > 0 ? <QuarterbackStatsTable lines={qbLines} /> : null}
                      {rbLines.length > 0 ? (
                        <div className={`${qbLines.length > 0 ? "border-t border-line/10" : ""}`}>
                          <RunningBackStatsTable lines={rbLines} />
                        </div>
                      ) : null}
                      {wrLines.length > 0 ? (
                        <div
                          className={`${qbLines.length > 0 || rbLines.length > 0 ? "border-t border-line/10" : ""}`}
                        >
                          <ReceivingStatsTable lines={wrLines} title="WR" />
                        </div>
                      ) : null}
                      {teLines.length > 0 ? (
                        <div
                          className={`${qbLines.length > 0 || rbLines.length > 0 || wrLines.length > 0 ? "border-t border-line/10" : ""}`}
                        >
                          <ReceivingStatsTable lines={teLines} title="TE" />
                        </div>
                      ) : null}
                      {kickerLines.length > 0 ? (
                        <div
                          className={`${detailedLines.length > kickerLines.length ? "border-t border-line/10" : ""}`}
                        >
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                                  <th className="w-[28%] px-4 py-2 font-normal">K</th>
                                  <th className="px-2 py-2 font-normal">FG%</th>
                                  <th className="px-2 py-2 font-normal">XP%</th>
                                  <th className="px-2 py-2 font-normal">LNG</th>
                                  <th className="px-2 py-2 font-normal">FGYDS</th>
                                  <th className="px-2 py-2 font-normal">0-19</th>
                                  <th className="px-2 py-2 font-normal">20-29</th>
                                  <th className="px-2 py-2 font-normal">30-39</th>
                                  <th className="px-2 py-2 font-normal">40-49</th>
                                  <th className="px-2 py-2 font-normal">50+</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line/5">
                                {kickerLines.map((line, idx) => {
                                  const raw = line.stats ?? {};
                                  const pair = (value: string | undefined): [number, number] => {
                                    const match = String(value ?? "0/0").match(
                                      /(\d+)\s*[-/]\s*(\d+)/,
                                    );
                                    return match ? [Number(match[1]), Number(match[2])] : [0, 0];
                                  };
                                  const [fgMade, fgAtt] = pair(
                                    raw["fieldGoalsMade/fieldGoalAttempts"],
                                  );
                                  const [xpMade, xpAtt] = pair(
                                    raw["extraPointsMade/extraPointAttempts"],
                                  );
                                  const longRaw = Number(
                                    String(raw.longFieldGoalMade ?? "0").match(/\d+/)?.[0] ?? 0,
                                  );
                                  const fieldGoals = line.fieldGoalDistances ?? [];
                                  const bucket = (min: number, max: number) =>
                                    fieldGoals.filter(
                                      (distance) => distance >= min && distance <= max,
                                    ).length;
                                  const fgyards = fieldGoals.reduce(
                                    (sum, distance) => sum + distance,
                                    0,
                                  );
                                  const longest = Math.max(longRaw, ...fieldGoals, 0);
                                  const cell = (value: string | number) => (
                                    <td className="px-2 py-2.5 whitespace-nowrap font-mono text-xs tabular-nums text-mute">
                                      {value}
                                    </td>
                                  );
                                  return (
                                    <tr key={`${line.name}-${idx}`} className="hover:bg-line/5">
                                      <td className="max-w-[240px] px-4 py-2.5 font-medium">
                                        <PlayerNameCell line={line} />
                                      </td>
                                      {cell(`${fgMade}/${fgAtt}`)}
                                      {cell(`${xpMade}/${xpAtt}`)}
                                      {cell(longest || 0)}
                                      {cell(fgyards)}
                                      {cell(bucket(0, 19))}
                                      {cell(bucket(20, 29))}
                                      {cell(bucket(30, 39))}
                                      {cell(bucket(40, 49))}
                                      {cell(fieldGoals.filter((distance) => distance >= 50).length)}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : null}
                      {punterLines.length > 0 ? (
                        <div
                          className={`${detailedLines.length > punterLines.length ? "border-t border-line/10" : ""}`}
                        >
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                                  <th className="w-[28%] px-4 py-2 font-normal">P</th>
                                  <th className="px-2 py-2 font-normal">PUNT</th>
                                  <th className="px-2 py-2 font-normal">AVG</th>
                                  <th className="px-2 py-2 font-normal">LNG</th>
                                  <th className="px-2 py-2 font-normal">PUYDS</th>
                                  <th className="px-2 py-2 font-normal">P20</th>
                                  <th className="px-2 py-2 font-normal">PTB</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line/5">
                                {punterLines.map((line, idx) => {
                                  const raw = line.stats ?? {};
                                  const number = (...keys: string[]) => {
                                    for (const key of keys) {
                                      const value = raw[key];
                                      if (value !== undefined && value !== null && value !== "") {
                                        const parsed = Number(String(value).replace(/,/g, ""));
                                        if (Number.isFinite(parsed)) return parsed;
                                      }
                                    }
                                    return 0;
                                  };
                                  const punts = number("punts", "puntAttempts", "puntsAttempted");
                                  const puntYards = number(
                                    "puntYards",
                                    "puntingYards",
                                    "grossPuntYards",
                                  );
                                  const avgRaw = number(
                                    "grossAvg",
                                    "grossAverage",
                                    "yardsPerPunt",
                                    "averagePuntYards",
                                  );
                                  const average = avgRaw || (punts > 0 ? puntYards / punts : 0);
                                  const longest = number("longestPunt", "longPunt", "longest");
                                  const inside20 = number(
                                    "puntsInside20",
                                    "puntsInsideThe20",
                                    "inside20",
                                  );
                                  const touchbacks = number(
                                    "puntTouchbacks",
                                    "puntingTouchbacks",
                                    "touchbacks",
                                  );
                                  const cell = (value: string | number) => (
                                    <td className="px-2 py-2.5 whitespace-nowrap font-mono text-xs tabular-nums text-mute">
                                      {value}
                                    </td>
                                  );
                                  return (
                                    <tr key={`${line.name}-${idx}`} className="hover:bg-line/5">
                                      <td className="max-w-[240px] px-4 py-2.5 font-medium">
                                        <PlayerNameCell line={line} />
                                      </td>
                                      {cell(punts)}
                                      {cell(average ? average.toFixed(1) : "0.0")}
                                      {cell(longest)}
                                      {cell(puntYards)}
                                      {cell(inside20)}
                                      {cell(touchbacks)}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : null}
                      {selectedTeamTab === "defense" && defensePositionGroups.length > 0 ? (
                        <div className={detailedLines.length > 0 ? "border-t border-line/10" : ""}>
                          {defensePositionGroups.map(({ position, lines }, groupIndex) => (
                            <div
                              key={position}
                              className={groupIndex > 0 ? "border-t border-line/10" : ""}
                            >
                              <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                  <thead>
                                    <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                                      <th className="w-[60%] px-4 py-2 font-normal">{position}</th>
                                      <th className="w-[40%] px-4 py-2 font-normal">Stat line</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-line/5">
                                    {lines.map((line, idx) => (
                                      <tr
                                        key={`${line.name}-${line.position}-${idx}`}
                                        className="hover:bg-line/5"
                                      >
                                        <td className="max-w-[320px] px-4 py-2.5 font-medium">
                                          <PlayerNameCell line={line} />
                                        </td>
                                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-mute">
                                          {line.statLine}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}
                      {selectedTeamTab === "offense" && otherLines.length > 0 ? (
                        <div
                          className={`overflow-x-auto ${detailedLines.length > 0 ? "border-t border-line/10" : ""}`}
                        >
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                                <th className="w-[42%] px-4 py-2 font-normal">Player</th>
                                <th className="w-[18%] px-2 py-2 font-normal">Pos</th>
                                <th className="w-[40%] px-4 py-2 font-normal">Stat line</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-line/5">
                              {otherLines.map((line, idx) => (
                                <tr
                                  key={`${line.name}-${line.position}-${idx}`}
                                  className="hover:bg-line/5"
                                >
                                  <td className="max-w-[220px] px-4 py-2.5 font-medium">
                                    <PlayerNameCell line={line} />
                                  </td>
                                  <td className="px-2 py-2.5 font-mono text-mute">
                                    {abbreviatePosition(line.position)}
                                  </td>
                                  <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-mute">
                                    {line.statLine}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}
                    </>
                  )}
                </Panel>
              </section>
              {showGameStatistics(game.status) && activeGameTab === "markets" ? (
                <section className="mt-6 space-y-4">
                  <MarketsViewTabs
                    view={marketsView}
                    onChange={setMarketsView}
                    first="Probabilities"
                  />
                  {marketsView === "lines" ? (
                    <AllLines
                      league={league === "nfl" ? "nfl" : "cfb"}
                      home={home}
                      away={away}
                      when={game.kickoffIso ?? game.kickoff}
                      status={game.status === "final" ? "final" : "live"}
                      quarters={game.quarters}
                      eventId={game.id}
                    />
                  ) : (
                    <Panel>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
                          Probabilities
                        </h2>
                        <div className="text-right text-xs text-mute">
                          <div className="flex items-center justify-end gap-1.5">
                            Spread:{" "}
                            <span className="font-mono font-semibold text-foreground">
                              <MarketSpreadLabel spread={game.spread} away={away} home={home} />
                            </span>
                          </div>
                          <div className="mt-1">
                            Total:{" "}
                            <span className="font-mono font-semibold text-foreground">
                              {game.total || "—"}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div
                        className="mt-4 grid grid-cols-3 gap-1 rounded-lg border border-line/10 p-1"
                        role="tablist"
                        aria-label="Probability type"
                      >
                        {(
                          [
                            ["moneyline", "Moneyline"],
                            ["cover", "Cover"],
                            ["total", "Total"],
                          ] as const
                        ).map(([tab, label]) => (
                          <button
                            key={tab}
                            type="button"
                            role="tab"
                            aria-selected={activeMarketTab === tab}
                            onClick={() => setActiveMarketTab(tab)}
                            className={`rounded-md px-2 py-2.5 font-disp text-xs font-semibold uppercase tracking-wider transition-colors sm:text-sm ${activeMarketTab === tab ? "bg-acc text-black" : "text-mute hover:bg-line/5 hover:text-foreground"}`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      {activeMarketTab === "total" ? (
                        <ProbabilityGraph
                          points={game.probabilities ?? []}
                          probabilityKey="overProbability"
                          away={away}
                          home={home}
                          logo={(team: Team) => <TeamLogo team={team} className="size-8" />}
                          totalLine={game.total || undefined}
                          unavailableText="Total probability needs the game's pregame over/under and play-by-play scores, which aren't available for this game."
                        />
                      ) : activeMarketTab === "cover" ? (
                        <ProbabilityGraph
                          points={game.probabilities ?? []}
                          probabilityKey="homeCoverProbability"
                          away={away}
                          home={home}
                          logo={(team: Team) => <TeamLogo team={team} className="size-8" />}
                          unavailableText="Cover probability needs the game's pregame spread and play-by-play probabilities, which aren't available for this game."
                        />
                      ) : (
                        <ProbabilityGraph
                          points={game.probabilities ?? []}
                          probabilityKey="homeWinProbability"
                          away={away}
                          home={home}
                          logo={(team: Team) => <TeamLogo team={team} className="size-8" />}
                          unavailableText="ESPN hasn't published win probabilities for this game yet."
                        />
                      )}
                    </Panel>
                  )}
                </section>
              ) : null}
              {/* Live / Finished games Props tab */}
              {activeGameTab === "props" ? (
                <section className="mt-6">
                  <LivePropsViews
                    live={game.status === "live" && !isCollegeId(game.id)}
                    pregame={<GamePropsTab game={game} away={away} home={home} />}
                    halftime={
                      <HalftimeLines
                        league="nfl"
                        id={game.id.replace(/^\D+-/, "")}
                        home={home.abbr}
                        away={away.abbr}
                      />
                    }
                  />
                  {isCollegeId(game.id) ? null : (
                    <GameQuarters
                      away={fullName(away)}
                      home={fullName(home)}
                      when={game.kickoffIso ?? ""}
                    />
                  )}
                </section>
              ) : null}
            </>
          ) : activeGameTab === "stats" ? (
            /* Upcoming games: use each team's season-to-date per-game averages. */
            <section className="mt-6">
              <div className="grid gap-6 lg:grid-cols-12">
                <Panel className="lg:col-span-7">
                  <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
                    Team statistics
                  </h2>
                  <p className="label-mono mt-1">Season averages per game</p>
                  <div className="mt-4">
                    {seasonAverages ? (
                      <StatComparison
                        game={{
                          ...game,
                          stats: { away: seasonAverages.away, home: seasonAverages.home },
                        }}
                      />
                    ) : (
                      <p className="py-4 text-center font-mono text-[11px] uppercase tracking-wider text-faint">
                        Loading season averages…
                      </p>
                    )}
                  </div>
                </Panel>
              </div>
            </section>
          ) : activeGameTab === "markets" ? (
            <section className="mt-6 space-y-6">
              <MarketsViewTabs view={marketsView} onChange={setMarketsView} first="Model" />
              {marketsView === "lines" ? (
                <AllLines
                  league={league === "nfl" ? "nfl" : "cfb"}
                  home={home}
                  away={away}
                  when={game.kickoffIso ?? game.kickoff}
                  status="scheduled"
                  eventId={game.id}
                />
              ) : league === "nfl" ? (
                // our own pregame model (nflverse lines), not ESPN's Matchup Predictor
                <PregameModelPanel game={game} away={away} home={home} />
              ) : (
                // college: our pregame model on the game's posted line (the books' when ESPN has none)
                <CfbPregameModel game={game} away={away} home={home} />
              )}
            </section>
          ) : activeGameTab === "props" ? (
            /* Upcoming / Scheduled games Props tab */
            <section className="mt-6">
              <GamePropsTab game={game} away={away} home={home} />
              {isCollegeId(game.id) ? null : (
                <GameQuarters
                  away={fullName(away)}
                  home={fullName(home)}
                  when={game.kickoffIso ?? ""}
                />
              )}
            </section>
          ) : activeGameTab === "gamecast" ? (
            <section className="mt-6">
              <SeasonLeaders game={game} away={away} home={home} />
            </section>
          ) : null}
        </>
      ) : null}
    </>
  );
}

const NFL_ROUND_LABEL = { WC: "Wild Card", DIV: "Divisional", CON: "Championship" } as const;

/** Super Bowl LX = the 2025 season's game, played in February 2026. */
export function superBowlNumber(kickoffIso: string | undefined): string {
  const year = new Date(kickoffIso ?? Date.now()).getUTCFullYear();
  let n = year - 1966;
  const parts: [number, string][] = [
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let out = "";
  for (const [v, r] of parts) while (n >= v) ((out += r), (n -= v));
  return out;
}

/**
 * NFL playoff games: the round's logo over the matchup (the game's own for the conference championships and the
 * Super Bowl), or its name, "AFC Wild Card", when the logo doesn't load.
 */
function NflRoundBanner({ game, home }: { game: Game; home: Team | undefined }) {
  const round = game.playoffRound;
  const conf =
    home?.conference === "AFC" || home?.conference === "NFC" ? home.conference : undefined;
  const [logoOk, setLogoOk] = useState(true);
  if (!round) return null;
  const word = "font-disp text-base font-semibold uppercase tracking-[0.15em] text-ink sm:text-lg";
  if (round === "SB") {
    const numeral = superBowlNumber(game.kickoffIso);
    return (
      <div className="mb-3 flex items-center justify-center">
        {/* the game's own logo (public/logos/super-bowl/<numeral>.png); its name when there's none */}
        {logoOk ? (
          <img
            src={`/logos/super-bowl/${numeral}.png`}
            alt={`Super Bowl ${numeral}`}
            className="h-12 w-auto max-w-[7rem] object-contain sm:h-14 sm:max-w-[8rem]"
            onError={() => setLogoOk(false)}
          />
        ) : (
          <span className={word}>Super Bowl {numeral}</span>
        )}
      </div>
    );
  }
  // each round's own logo, which says it all (the NFL's set since 2016: every season here)
  const logo =
    round === "WC"
      ? "wild-card"
      : round === "DIV"
        ? "divisional"
        : conf && `${conf.toLowerCase()}-championship`;
  if (logo && logoOk)
    return (
      <div className="mb-3 flex items-center justify-center">
        <img
          src={`/logos/nfl-playoffs/${logo}.png`}
          alt={[conf, NFL_ROUND_LABEL[round]].filter(Boolean).join(" ")}
          className="h-16 w-auto object-contain sm:h-20"
          onError={() => setLogoOk(false)}
        />
      </div>
    );
  return (
    <div className="mb-3 flex items-center justify-center gap-2">
      {conf ? (
        <span
          className={`font-disp text-base font-bold uppercase tracking-wide sm:text-lg ${conf === "AFC" ? "text-loss" : "text-acc"}`}
        >
          {conf}
        </span>
      ) : null}
      <span className={word}>{NFL_ROUND_LABEL[round]}</span>
    </div>
  );
}

/** The bowl's logo (the CFP logo and the round for a playoff game with no bowl), centered over the matchup; its name that season when there's no logo for it. */
function BowlBanner({ note, kickoff }: { note?: string; kickoff?: string }) {
  const bowl = bowlOf(note, kickoff);
  const name = bowlName(note);
  if (!bowl && !name) return null;
  return (
    <div
      className="mb-3 flex items-center justify-center gap-3 text-center font-disp text-base font-semibold uppercase tracking-[0.15em] text-ink sm:text-lg"
      title={note}
    >
      {bowl ? (
        <>
          <BowlMark
            key={bowl.logo}
            bowl={bowl}
            className="h-14 max-w-[7rem] sm:h-16 sm:max-w-[8rem]"
          />
          {bowl.label}
        </>
      ) : (
        name
      )}
    </div>
  );
}

/** "[Big 12 logo] Championship", centered over the matchup of a conference title game. */
function TitleGameBanner({ note }: { note?: string }) {
  const conf = titleGameConference(note);
  const [src, setSrc] = useState<string | undefined>(conf?.logo);
  if (!conf) return null;
  return (
    <div className="mb-3 flex items-center justify-center gap-2" title={note}>
      {src ? (
        <img
          src={src}
          alt={conf.name}
          className="h-7 w-auto max-w-[5.5rem] object-contain sm:h-8 sm:max-w-[6.5rem]"
          // wide wordmarks (C-USA) are capped in width so every conference reads about the same size;
          // some conferences have no dark-background logo: fall back to the standard one, then text
          onError={() => setSrc(src === conf.logo ? conf.logoLight : undefined)}
        />
      ) : (
        <span className="font-disp text-base font-semibold uppercase tracking-wide text-ink sm:text-lg">
          {conf.name.replace(/ Conference$/, "")}
        </span>
      )}
      <span className="font-disp text-base font-semibold uppercase tracking-[0.15em] text-ink sm:text-lg">
        Championship
      </span>
    </div>
  );
}

/** Where the game is played, under the date (finished) or kickoff time (upcoming): city, stadium on hover. */
function GameLocation({ game }: { game: Game }) {
  const where = game.location || game.venue;
  if (!where) return null;
  return (
    <span
      className="mt-0.5 max-w-[11rem] truncate text-center font-mono text-[10px] text-faint"
      title={game.venue && game.location ? `${game.venue}, ${game.location}` : where}
    >
      {where}
    </span>
  );
}

/** The Markets tab's two views: the model (or live probabilities) and every book's lines. */
/** College ★ best bets on this game, with the rule behind each and its result once final. */
function cfbGameBets(picks: CfbPick[]): GameBet[] {
  return picks.map((p) => {
    const team = teamById(p.side === "home" ? p.game.homeTeamId : p.game.awayTeamId);
    const line = p.line === 0 ? "PK" : p.line > 0 ? `+${p.line}` : String(p.line);
    return {
      key: `${p.rule}-${p.market}`,
      stars: starsOf(`cfb-${p.rule}`),
      label: "Best bet",
      text:
        p.market === "total"
          ? `${p.side === "over" ? "Over" : "Under"} ${p.line}`
          : p.market === "team-total"
            ? `${team?.abbr} team total over ${p.line}`
            : `${team?.abbr} ${line}`,
      team: p.market === "total" ? undefined : team?.abbr,
      why: [
        CFB_RULES.find((r) => r.id === p.rule)?.title,
        p.lastLoss ? `lost by ${Math.abs(p.lastLoss.margin)} last game` : "",
        p.miles ? `visitor traveled ${p.miles.toLocaleString()} mi` : "",
        p.model !== undefined ? `model ${p.model} · bet at the opener` : "",
        p.heisman,
        p.rule === "rivalry" && p.open !== undefined
          ? p.moved !== undefined && p.moved >= 0.5
            ? `opened ${p.open > 0 ? "+" : ""}${p.open}, moved ${p.moved} toward the home team: add at this number`
            : `opened ${p.open > 0 ? "+" : ""}${p.open} · add if the home team takes money`
          : "",
      ]
        .filter(Boolean)
        .join(" · "),
      to: "/cfb/model",
      result: p.result === "win" || p.result === "loss" || p.result === "push" ? p.result : null,
    };
  });
}

/**
 * The books' main full-game line from the saved lines (home perspective): the spread and total most
 * major books post, and DraftKings' moneyline (else the first book with both sides).
 */
export function bookPregameLines(books: FullBookLine[]): PregameLines | null {
  const rows = fullGameRows(books);
  const sp = rows.find((r) => r[1] === "sp");
  const ou = rows.find((r) => r[1] === "ou");
  const homeSpread = sp ? mainLine(sp) : null;
  const total = ou ? mainLine(ou) : null;
  const ml =
    books.find((b) => b.key === "draftkings" && b.ml?.[0] != null && b.ml?.[1] != null)?.ml ??
    books.find((b) => b.key !== "consensus" && b.ml?.[0] != null && b.ml?.[1] != null)?.ml ??
    null;
  if (homeSpread == null && total == null && !ml) return null;
  return {
    homeFavoredBy: homeSpread == null ? null : -homeSpread,
    total,
    homeMoneyline: ml?.[0] ?? null,
    awayMoneyline: ml?.[1] ?? null,
  };
}

/**
 * College football's Markets › Model: our pregame model on ESPN's posted line, with anything ESPN left
 * blank (often bowls) filled from the books' saved lines, the same ones the score box falls back to.
 */
function CfbPregameModel({ game, away, home }: { game: Game; away: Team; home: Team }) {
  const espn = footballLines(game);
  const need = !espn || espn.homeFavoredBy == null || espn.total == null;
  const q = useLineGame(
    "cfb",
    need ? fullName(home) : "",
    need ? fullName(away) : "",
    game.kickoffIso ?? game.kickoff,
    game.id,
  );
  const books = need ? bookPregameLines(q.data?.books ?? []) : null;
  const lines: PregameLines | null =
    espn && books
      ? {
          homeFavoredBy: espn.homeFavoredBy ?? books.homeFavoredBy,
          total: espn.total ?? books.total,
          homeMoneyline: espn.homeMoneyline ?? books.homeMoneyline,
          awayMoneyline: espn.awayMoneyline ?? books.awayMoneyline,
        }
      : (espn ?? books);
  return (
    <PostedLinePregamePanel
      league="cfb"
      lines={lines}
      away={footballSide(away)}
      home={footballSide(home)}
      notes={PREGAME_NOTES.cfb}
      source={espn && !books ? "ESPN's posted line" : "the books' main line"}
    />
  );
}

/**
 * The score box's "Spread · O/U" line. ESPN's line when it has one; otherwise the line most major books post
 * (the same saved lines as the Markets tab's All lines, which shares this query), so games ESPN leaves blank,
 * like many bowls, still show their numbers.
 */
function ScoreBoxLines({
  game,
  away,
  home,
  league,
}: {
  game: Game;
  away: Team;
  home: Team;
  league: "nfl" | "cfb";
}) {
  const needSpread = !game.spread || game.spread === "—";
  const needTotal = !(Number.isFinite(game.total) && game.total > 0);
  const need = needSpread || needTotal;
  const q = useLineGame(
    league,
    need ? fullName(home) : "",
    need ? fullName(away) : "",
    game.kickoffIso ?? game.kickoff,
    game.id,
  );
  const rows = need ? fullGameRows(q.data?.books ?? []) : [];
  const sp = rows.find((r) => r[1] === "sp");
  const ou = rows.find((r) => r[1] === "ou");
  const homeSpread = sp ? mainLine(sp) : null;
  const bookTotal = ou ? mainLine(ou) : null;
  const spread = !needSpread
    ? game.spread
    : homeSpread == null
      ? game.spread
      : homeSpread === 0
        ? "PK"
        : homeSpread < 0
          ? `${home.abbr} ${homeSpread}`
          : `${away.abbr} -${homeSpread}`;
  const total = !needTotal ? game.total : (bookTotal ?? game.total);
  const shown = { ...game, spread, total: total ?? 0 } as Game;
  const { spread: spreadClass, total: totalClass } = marketResultClass(shown, away, home);
  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-line/10 pt-3 font-mono text-[11px] text-mute">
      <span>Spread:</span>

      <span className={`inline-flex items-center ${spreadClass}`}>
        <SpreadBadge spread={spread} away={away} home={home} />
      </span>

      <span className="text-mute">·</span>

      <span>O/U:</span>

      <span className={`font-semibold tabular-nums ${totalClass}`}>{total || "—"}</span>
    </div>
  );
}
