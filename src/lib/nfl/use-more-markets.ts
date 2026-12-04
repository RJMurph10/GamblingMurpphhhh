import { useQuery } from "@tanstack/react-query";
import { getNflMoreMarkets, getNflPartials } from "@/lib/nfl/more-markets.functions";
import { useLineGame } from "@/lib/shared/use-all-lines";

/** Every book's halves, quarters, team totals, specials and player period props (props-site markets/nfl.json). */
export const useNflMoreMarkets = () =>
  useQuery({
    queryKey: ["nfl-more-markets"],
    queryFn: () => getNflMoreMarkets(),
    staleTime: 10 * 60_000,
    retry: 1,
  });

/** The quarter / half edge finder's flags and record. */
export const useNflPartials = () =>
  useQuery({
    queryKey: ["nfl-partials"],
    queryFn: () => getNflPartials(),
    staleTime: 10 * 60_000,
    retry: 1,
  });

/** One game's saved lines for the "All lines" view. */
export const useNflLineGame = (home: string, away: string, when: string, eventId?: string) =>
  useLineGame("nfl", home, away, when, eventId);
