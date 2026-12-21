/** League logos (public/logos/leagues), shared by the header and the home page. */
export const LEAGUE_LOGOS: Partial<Record<string, string>> = {
  nfl: "/logos/leagues/nfl.png",
  nba: "/logos/leagues/nba.png",
  nhl: "/logos/leagues/nhl.png",
  mlb: "/logos/leagues/mlb.png",
  wnba: "/logos/leagues/wnba.png",
  pll: "/logos/leagues/pll.png",
  nll: "/logos/leagues/nll.png",
  cfb: "/logos/leagues/cfb.png",
  cbb: "/logos/leagues/cbb.png",
  wcbb: "/logos/leagues/wcbb.png",
  cbase: "/logos/leagues/cbase.png",
  clax: "/logos/leagues/clax.png",
};

/** A league's dashboard (the NFL's moved to /nfl when the home page became every league's). */
export const leagueHome = (id: string, prefix: string) => (id === "nfl" ? "/nfl" : prefix);
