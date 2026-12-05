import { etDays, gameFirst, scheduleFirst } from "@/lib/shared/snapshots.server";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  fetchNhlGameDetail,
  fetchNhlGameProps,
  fetchNhlPlayerIndex,
  fetchNhlDays,
  fetchNhlSchedule,
} from "./nhl.server";

/** The NHL season so far plus the next two weeks, with sportsbook lines where ESPN has them. */
export const getNhlSchedule = createServerFn({ method: "GET" }).handler(async () =>
  scheduleFirst("nhl", fetchNhlSchedule, {
    // only the live games' days from ESPN; the rest from the saved copy
    live: (busy) => fetchNhlDays(etDays(busy)),
  }),
);

/** Every rostered player with this season's totals (last season's until the new one has stats). */
export const getNhlPlayerIndex = createServerFn({ method: "GET" }).handler(async () =>
  fetchNhlPlayerIndex(),
);

/** DraftKings player props for a game, when ESPN has posted them. */
export const getNhlGameProps = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z.object({ gameId: z.string(), awayId: z.string(), homeId: z.string() }).parse(data),
  )
  .handler(async ({ data }) => fetchNhlGameProps(data.gameId, data.awayId, data.homeId));

/** Play-by-play, box score and team statistics for a game. */
export const getNhlGameDetail = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ gameId: z.string() }).parse(data))
  .handler(async ({ data }) =>
    gameFirst("nhl", data.gameId, () => fetchNhlGameDetail(data.gameId)),
  );
