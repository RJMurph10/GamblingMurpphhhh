import { etDays, gameFirst, scheduleFirst } from "@/lib/shared/snapshots.server";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  fetchMlbClosingLines,
  fetchMlbGameDetail,
  fetchMlbDays,
  fetchMlbPlayers,
  fetchMlbSchedule,
} from "./mlb.server";
import { withStoredOpeners } from "./openers.server";
import { fetchWrigleyWind } from "./wrigley.server";
import { fetchMlbWeather, fetchMlbPastWeather } from "./weather.server";

/** The MLB season so far plus the next two weeks, with probable pitchers and lines. */
export const getMlbSchedule = createServerFn({ method: "GET" }).handler(async () =>
  withStoredOpeners(
    await scheduleFirst("mlb", fetchMlbSchedule, {
      // only the live games' days from ESPN; the rest from the saved copy
      live: (busy) => fetchMlbDays(etDays(busy)),
    }),
  ),
);

/** Play-by-play and box score for a game. */
export const getMlbGameDetail = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ gameId: z.string() }).parse(data))
  .handler(async ({ data }) =>
    gameFirst("mlb", data.gameId, () => fetchMlbGameDetail(data.gameId)),
  );

/** A club's roster now with each player's season so far. */
export const getMlbPlayers = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ teamId: z.string(), season: z.number() }).parse(data))
  .handler(async ({ data }) => fetchMlbPlayers(data.teamId, data.season));

/** Closing lines for up to 20 finished games (one month per call). */
export const getMlbClosingLines = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({ games: z.array(z.object({ id: z.string(), date: z.string() })).max(20) })
      .parse(data),
  )
  .handler(async ({ data }) => fetchMlbClosingLines(data.games));

/** First-pitch wind forecasts for upcoming Cubs home games (the Wrigley wind-out best bet). */
export const getWrigleyWind = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({ games: z.array(z.object({ id: z.string(), date: z.string() })).max(20) })
      .parse(data),
  )
  .handler(async ({ data }) => fetchWrigleyWind(data.games));

/** First-pitch temperature and wind for upcoming games at open-air parks (the game-day run factors). */
export const getMlbWeather = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({
        games: z.array(z.object({ id: z.string(), date: z.string(), home: z.string() })).max(60),
      })
      .parse(data),
  )
  .handler(async ({ data }) => fetchMlbWeather(data.games));

/** First-pitch weather for finished games at open-air parks (season grade with game-day factors). */
export const getMlbPastWeather = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({ games: z.array(z.tuple([z.string(), z.string(), z.string()])).max(3000) })
      .parse(data),
  )
  .handler(async ({ data }) => fetchMlbPastWeather(data.games));
