import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel } from "@/components/shared/booth";
import { CbbLogo } from "@/components/cbb/CbbBits";
import { claxRecord, type ClaxTeamRef } from "@/lib/clax/clax";

type Rec = ReturnType<typeof claxRecord>;
import { useClaxSeason, useClaxShownSeason } from "@/lib/clax/use-clax";

export const Route = createFileRoute("/clax/teams/")({
  head: () => ({ meta: [{ title: "Teams — GamblingCLAX" }] }),
  component: ClaxTeams,
});

function ClaxTeams() {
  // this season once its full slate is posted, last season until then
  const shown = useClaxShownSeason();
  const { data, isLoading: seasonLoading } = useClaxSeason(shown.season);
  const loading = shown.isLoading || seasonLoading;
  // grouped by conference (the NCAA's), best record first; independents last
  const groups = useMemo(() => {
    const by = new Map<string, { t: ClaxTeamRef; r: Rec; c: Rec }[]>();
    for (const t of data.teams) {
      const mine = data.games.filter((g) => g.home.team.id === t.id || g.away.team.id === t.id);
      // Division I: teams with games against more than a couple of opponents
      if (mine.length < 4) continue;
      const conf = !t.confId || /independent/i.test(t.confId) ? "Independent" : t.confId;
      const row = {
        t,
        r: claxRecord(data.games, t.id),
        c: claxRecord(
          mine.filter((g) => g.conference),
          t.id,
        ),
      };
      by.set(conf, [...(by.get(conf) ?? []), row]);
    }
    const pct = (x: Rec) => (x.w + x.l ? x.w / (x.w + x.l) : 0);
    return [...by.entries()]
      .map(([conf, list]) => ({
        conf,
        list: list.sort(
          (a, b) =>
            pct(b.c) - pct(a.c) ||
            pct(b.r) - pct(a.r) ||
            b.r.w - a.r.w ||
            a.t.short.localeCompare(b.t.short),
        ),
      }))
      .sort((a, b) =>
        a.conf === "Independent" ? 1 : b.conf === "Independent" ? -1 : a.conf.localeCompare(b.conf),
      );
  }, [data]);
  return (
    <>
      <PageTitle eyebrow={`Men's college lacrosse · ${data.season} season`} title="Teams" />
      {groups.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map(({ conf, list }) => (
            <Panel key={conf}>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="font-disp text-lg font-semibold uppercase tracking-tight">{conf}</h2>
                <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
                  {list.length} teams
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {list.map(({ t, r, c }) => (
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
                        {r.w}-{r.l}
                        {conf !== "Independent" && c.w + c.l ? ` · ${c.w}-${c.l} conf` : ""}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <Panel>
          <p className="py-6 text-center font-mono text-xs text-mute">
            {loading ? "Loading teams…" : "No college lacrosse results saved for this season yet."}
          </p>
        </Panel>
      )}
    </>
  );
}
