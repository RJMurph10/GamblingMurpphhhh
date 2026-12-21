import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageTitle } from "@/components/shared/booth";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { ClaxResults, ClaxUpcoming } from "@/components/clax/ClaxTables";
import { claxSeasonOf, claxSeasons } from "@/lib/clax/clax";
import { useClaxSeason, useClaxShownSeason } from "@/lib/clax/use-clax";

export const Route = createFileRoute("/clax/games/")({
  head: () => ({ meta: [{ title: "Games — GamblingCLAX" }] }),
  component: ClaxGames,
});

function ClaxGames() {
  const current = claxSeasonOf();
  // this season once its full slate is posted, last season until then (or the one picked)
  const shown = useClaxShownSeason();
  const [picked, setSeason] = useState<number | null>(null);
  const season = picked ?? shown.season;
  const { data, isLoading } = useClaxSeason(season);
  const results = useMemo(
    () =>
      data.games
        .filter((g) => g.status === "final" || g.status === "live")
        .sort((a, b) => b.date.localeCompare(a.date)),
    [data.games],
  );
  return (
    <>
      <PageTitle eyebrow="Men's college lacrosse" title="Games" />
      <SeasonSelect
        value={String(season)}
        onChange={(v) => setSeason(Number(v))}
        options={claxSeasons().map((y) => ({ value: String(y), label: `${y} Season` }))}
      />
      <div className="space-y-6">
        {season === current ? (
          <ClaxUpcoming
            games={data.games}
            emptyText={isLoading ? "Loading…" : "No games in the next week."}
          />
        ) : null}
        <ClaxResults
          title="Results"
          games={results}
          emptyText={isLoading ? "Loading…" : "No finished games in this season."}
          aside={<span className="label-mono">{results.length} games</span>}
        />
      </div>
    </>
  );
}
