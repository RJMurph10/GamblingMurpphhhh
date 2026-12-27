import { createFileRoute, Link } from "@tanstack/react-router";
import { ClaxModelRecord } from "@/components/clax/ClaxModel";
import { EveryGameTable, WeightsTable } from "@/components/shared/LaxModelParts";
import { PageTitle, Panel } from "@/components/shared/booth";
import { useClaxModel } from "@/lib/clax/clax-model";
import { useClaxSeason, useClaxShownSeason } from "@/lib/clax/use-clax";

import { useMemo } from "react";
import { CbbLogo } from "@/components/cbb/CbbBits";
import { ModelBoxes, ModelDetails, ModelTabs, sideLogos } from "@/components/shared/ModelTabs";
import { hoopsRef, laxLines } from "@/lib/shared/model-tabs";

export const Route = createFileRoute("/clax/model")({
  head: () => ({
    meta: [
      { title: "Model — GamblingCLAX" },
      {
        name: "description",
        content:
          "How the college lacrosse model works (a totals model, a sides model and ★★/★ best bets graded on four seasons of DraftKings lines) and every season's record.",
      },
    ],
  }),
  component: ClaxModelPage,
});

/** Plain names for the model inputs (s_ = both teams together, d_ = home minus away). */
const LABELS: Record<string, string> = {
  total: "Posted total",
  temp: "Faceoff temperature (indoors = 68°F)",
  s_pace: "Shot pace, both teams",
  s_gf: "Goals per game, both teams",
  s_shp: "Shooting %, both teams",
  s_clr: "Clear %, both teams",
  s_fo: "Faceoff %, both teams",
  s_to: "Turnovers, both teams",
  d_to: "Turnover gap",
  spread: "Posted spread",
  d_gf: "Goals for gap",
  d_ga: "Goals against gap",
  d_shp: "Shooting % gap",
  d_sv: "Save % gap",
  d_fo: "Faceoff % gap",
  d_clr: "Clear % gap",
};

function ClaxModelPage() {
  const q = useClaxModel();
  const f = q.data;
  // last season until this one's schedule is out, with any new games that are already up
  const shown = useClaxShownSeason();
  const season = useClaxSeason(shown.season).data;
  const now = useClaxSeason().data;
  const games = useMemo(
    () => (season.season === now.season ? now.games : [...season.games, ...now.games]),
    [season, now],
  );
  const picks = useMemo(
    () =>
      laxLines(
        games.map((g) => {
          const m = f?.games[g.id];
          return {
            ref: { ...hoopsRef(g), away: g.away.team.short, home: g.home.team.short },
            mlHome: g.odds?.mlHome ?? null,
            mlAway: g.odds?.mlAway ?? null,
            spread: g.odds?.spread ?? null,
            total: g.odds?.total ?? null,
            every: m?.[3] ?? null,
            picks: m?.[2] ?? [],
          };
        }),
        "clax",
      ),
    [games, f],
  );
  const logo = useMemo(
    () => sideLogos(games, (t) => <CbbLogo team={t} className="size-5" />),
    [games],
  );
  return (
    <>
      <PageTitle eyebrow="College lacrosse" title="Model" />
      <ModelBoxes picks={picks} />
      <ModelTabs
        props={{
          sport: "basketball",
          picks: [],
          none: "No player props in college lacrosse yet.",
        }}
        lines={{
          league: "clax",
          picks,
          loading: q.isLoading || shown.isLoading,
          to: "/clax/games/$gameId",
          logo,
          more: (
            <>
              <ModelDetails title="How the model works, past seasons">
                <div className="space-y-6">
                  <Panel>
                    <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
                      The short version
                    </h2>
                    <div className="mt-3 space-y-2 text-sm leading-relaxed text-foreground/90">
                      <p>
                        Every Division I team gets season-to-date rates from its earlier games only
                        (goals, shooting and save %, faceoffs, clears, turnovers, shot pace), pulled
                        toward the league average early in the season. A <b>totals model</b>{" "}
                        compares them, plus the faceoff weather, with the posted total; a{" "}
                        <b>sides model</b> does the same with the spread. Each season is graded on a
                        fit that never saw it.
                      </p>
                      <p>
                        <b>Every game</b> gets a winner, a side against the spread and an
                        over/under, like the NFL model. <b>Best bets</b> are the rules that made
                        money at DraftKings&apos; real prices: <b>★★</b> in all four seasons since
                        2023, <b>★</b> in three of four. Leans are tracked, not bet. One total and
                        one side a game.
                      </p>
                      <p className="text-mute">
                        Picks for each game are on its page:{" "}
                        <Link to="/clax/games" className="text-acc">
                          Games →
                        </Link>
                      </p>
                    </div>
                  </Panel>
                  {f?.every ? (
                    <EveryGameTable
                      every={f.every}
                      note="Winner = picked team won · ATS and O/U at the posted line (52.4% breaks even at −110) · games where both teams have 4+ games of stats."
                    />
                  ) : null}
                  <ClaxModelRecord />
                  {f ? (
                    <div className="grid gap-6 lg:grid-cols-2">
                      <WeightsTable
                        title="Totals model"
                        aside={`goals per SD · ${f.model.trainedOn.toLocaleString()} games`}
                        features={f.model.features}
                        weights={f.model.weights}
                        labels={LABELS}
                      />
                      {f.model.sides ? (
                        <WeightsTable
                          title="Sides model"
                          aside="home result vs spread, per SD"
                          features={f.model.sides.features}
                          weights={f.model.sides.weights}
                          labels={LABELS}
                        />
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </ModelDetails>
            </>
          ),
        }}
      />
    </>
  );
}
