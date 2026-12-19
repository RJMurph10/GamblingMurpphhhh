import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel } from "@/components/shared/booth";
import { CbbLogo } from "@/components/cbb/CbbBits";
import { claxRecord, claxSeasonOf } from "@/lib/clax/clax";
import { useClaxSeason } from "@/lib/clax/use-clax";

export const Route = createFileRoute("/clax/teams/")({
  head: () => ({ meta: [{ title: "Teams — GamblingCLAX" }] }),
  component: ClaxTeams,
});

function ClaxTeams() {
  const current = claxSeasonOf();
  const now = useClaxSeason(current);
  // before the schedule is out, list last season's teams
  const last = useClaxSeason(current - 1);
  const data = now.data.teams.length ? now.data : last.data;
  const loading = now.isLoading || (!now.data.teams.length && last.isLoading);
  const rows = useMemo(
    () =>
      data.teams
        .map((t) => ({ t, r: claxRecord(data.games, t.id) }))
        // Division I first: teams with games against more than a couple of opponents
        .filter(
          (x) =>
            data.games.filter((g) => g.home.team.id === x.t.id || g.away.team.id === x.t.id)
              .length >= 4,
        ),
    [data],
  );
  return (
    <>
      <PageTitle eyebrow={`Men's college lacrosse · ${data.season} season`} title="Teams" />
      {rows.length ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ t, r }) => (
            <Link
              key={t.id}
              to="/clax/teams/$teamId"
              params={{ teamId: t.id }}
              className="glass flex items-center gap-3 p-3 transition-shadow hover:glow"
            >
              <CbbLogo team={t} className="size-9" />
              <span className="min-w-0">
                <span className="block truncate font-disp text-lg font-semibold uppercase leading-none tracking-tight">
                  {t.short}
                </span>
                <span className="mt-1 block truncate font-mono text-[10px] uppercase tracking-wider text-faint">
                  {t.nickname} · {r.w}-{r.l}
                </span>
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <Panel>
          <p className="py-6 text-center font-mono text-xs text-mute">
            {loading ? "Loading teams…" : "ESPN has no college lacrosse teams for this season yet."}
          </p>
        </Panel>
      )}
    </>
  );
}
