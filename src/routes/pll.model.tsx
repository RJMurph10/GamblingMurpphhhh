import { createFileRoute, Link } from "@tanstack/react-router";
import { PllModelRecord } from "@/components/pll/PllModel";
import { EveryGameTable, WeightsTable } from "@/components/shared/LaxModelParts";
import { PageTitle, Panel } from "@/components/shared/booth";
import { usePllModel } from "@/lib/pll/pll-model";
import { currentPllSeason, usePllLines, usePllSeason } from "@/lib/pll/use-pll";

import { useMemo } from "react";
import { PllLogo } from "@/components/pll/PllBits";
import { linesFor } from "@/lib/pll/lines";
import { teamOf } from "@/lib/pll/pll";
import { ModelBoxes, ModelDetails, ModelTabs } from "@/components/shared/ModelTabs";
import { laxLines } from "@/lib/shared/model-tabs";

export const Route = createFileRoute("/pll/model")({
  head: () => ({
    meta: [
      { title: "Model — GamblingPLL" },
      {
        name: "description",
        content:
          "How the PLL model works (a totals model, a sides model and ★★/★ best bets graded on four seasons of lines) and every season's record.",
      },
    ],
  }),
  component: PllModelPage,
});

const LABELS: Record<string, string> = {
  total: "Posted total",
  temp: "Faceoff temperature",
  alt: "Altitude (Denver, Salt Lake City)",
  shoot: "Shooting, both clubs",
  pace: "Shot pace, both clubs",
  spread: "Posted spread",
  d_gf: "Goals for gap",
  d_ga: "Goals against gap",
  d_shoot: "Shooting gap",
};

function PllModelPage() {
  const q = usePllModel();
  const f = q.data;
  const seasonQ = usePllSeason(currentPllSeason());
  const lines = usePllLines().data;
  const season = seasonQ.data;
  const picks = useMemo(
    () =>
      laxLines(
        (season?.games ?? []).map((g) => {
          const m = f?.games[g.id];
          const saved = linesFor(g, season, lines)?.latest;
          const club = (id: string) => teamOf(season, id)?.short ?? id;
          return {
            ref: {
              id: g.id,
              when: g.date,
              away: club(g.away.teamId),
              home: club(g.home.teamId),
              status: g.status,
              score:
                g.status !== "scheduled" && g.away.score !== null && g.home.score !== null
                  ? [g.away.score, g.home.score]
                  : null,
            },
            mlHome: saved?.mlHome ?? null,
            mlAway: saved?.mlAway ?? null,
            // the model file has the line each pick was graded at
            spread: m?.[3]?.[7] ?? saved?.spread ?? null,
            total: m?.[3]?.[8] ?? saved?.total ?? null,
            every: m?.[3] ?? null,
            picks: m?.[2] ?? [],
          };
        }),
        "pll",
      ),
    [season, lines, f],
  );
  const byId = useMemo(() => new Map((season?.games ?? []).map((g) => [g.id, g])), [season]);
  return (
    <>
      <PageTitle eyebrow="PLL" title="Model" />
      <ModelBoxes picks={picks} />
      <ModelTabs
        props={{
          sport: "basketball",
          picks: [],
          none: "No player props in the PLL yet.",
        }}
        lines={{
          league: "pll",
          picks,
          loading: q.isLoading || seasonQ.isLoading,
          to: "/pll/games/$gameId",
          logo: (g, side) => {
            const id = byId.get(g.id)?.[side].teamId;
            return id ? <PllLogo team={teamOf(season, id)} className="size-5" /> : null;
          },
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
                        Each club&apos;s season-to-date rates (goals for and against, points per
                        shot, shot pace, faceoff %) come from the PLL team-stat sheets, from earlier
                        games only. A <b>totals model</b> compares them, plus the faceoff
                        temperature and altitude, with the posted total; a <b>sides model</b> does
                        the same with the spread. Each season is graded on a fit that never saw it.
                      </p>
                      <p>
                        <b>Every game</b> gets a winner, a side against the spread and an
                        over/under, like the NFL model. <b>Best bets</b> set their own tier from
                        their record: <b>★★</b> made money in every season since the rule began
                        (2023; the faceoff rules 2024, when long poles left the faceoff), <b>★</b>{" "}
                        in all but one. Leans are tracked, not bet. One total and one side a game.
                      </p>
                      <p className="text-mute">
                        The model starts in 2023, when the PLL cut the shot clock after a faceoff
                        win from 52 to 32 seconds: it changed pace, totals and what a faceoff is
                        worth, so earlier seasons are a different game (their lines still show on
                        the Games pages). Early model: about 40 lined games a season, so every
                        record here is a small sample. Picks for each game are on its page:{" "}
                        <Link to="/pll/games" className="text-acc">
                          Games →
                        </Link>
                      </p>
                    </div>
                  </Panel>
                  {f?.every ? (
                    <EveryGameTable
                      every={f.every}
                      note="Winner = picked team won · ATS and O/U at the saved line (52.4% breaks even at −110) · every game with a saved spread and total."
                    />
                  ) : null}
                  <PllModelRecord />
                  {f?.model ? (
                    <div className="grid gap-6 lg:grid-cols-2">
                      <WeightsTable
                        title="Totals model"
                        aside={`goals per SD · ${f.model.trainedOn} games`}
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
