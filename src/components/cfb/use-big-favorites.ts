/** This season's posted 35+ favorite picks, each on its game. */
import { useMemo } from "react";
import type { Game } from "@/data/shared/games";
import {
  bigFavoriteBets,
  favoriteRecord,
  placeFavorites,
  useBigFavorites,
} from "@/lib/cfb/big-favorites";

export function useFavoriteBets(games: Game[]) {
  const q = useBigFavorites();
  const placed = useMemo(() => placeFavorites(q.data, games), [q.data, games]);
  const record = useMemo(() => favoriteRecord(placed), [placed]);
  return { placed, record, loading: q.isLoading };
}

/** The same picks on one game's page (nothing for an NFL game). */
export function useFavoriteGameBets(game: Game | undefined) {
  const { data } = useBigFavorites(Boolean(game));
  return useMemo(
    () => (game && data ? bigFavoriteBets(placeFavorites(data, [game]), game.id) : []),
    [game, data],
  );
}
