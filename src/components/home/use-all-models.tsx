/**
 * Every league's ★ best-bets record for its latest season, worked out in the browser a couple of leagues at a
 * time. The home page's total and the calendar both read it, so they always agree.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { PROBES } from "@/components/home/HomeModelProbes";
import { LAX_PROBES } from "@/components/home/LaxBets";
import { useHomeModels, type HomeModel } from "@/lib/shared/home-models";
import type { TopBet } from "@/lib/shared/top-bets";

const SAVED = "home-models-v2";

/** The last complete set of league records this browser worked out (none, or from more than a day ago). */
function readSavedModels(): HomeModel[] | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(SAVED) ?? "null") as {
      at: number;
      list: HomeModel[];
    } | null;
    return v && Date.now() - v.at < 86_400_000 && Array.isArray(v.list) ? v.list : null;
  } catch {
    return null;
  }
}

function writeSavedModels(list: HomeModel[]) {
  try {
    // a season of bets is too much to store: only the ones around today
    const near = (when: string) => Math.abs(Date.parse(when) - Date.now()) < 36 * 3_600_000;
    const slim = list.map((m) => ({ ...m, bets: m.bets?.filter((b) => near(b.when)) }));
    window.localStorage.setItem(SAVED, JSON.stringify({ at: Date.now(), list: slim }));
  } catch {
    // storage full or blocked: the next visit just grades again
  }
}

export interface AllModels {
  /** Render these: one invisible component per league does the work. */
  probes: ReactNode;
  /** Every league once all are in; until then the last complete set from this browser, if any. */
  shown: HomeModel[] | null;
  complete: boolean;
  /** Every league's ★ bets: the whole season once complete, before that the last visit's around today. */
  bets: TopBet[];
  /** All the bets are in, lacrosse too. */
  betsReady: boolean;
}

export function useAllModels(): AllModels {
  const models = useHomeModels();
  // each league's dashboard ★ record, worked out one league after another
  const [done, setDone] = useState<Record<string, HomeModel | null>>({});
  // two leagues at a time, so the whole total is ready sooner
  const waiting = PROBES.filter(([id]) => !(id in done));
  const next = waiting[0];
  const reporters = useMemo(
    () =>
      Object.fromEntries(
        PROBES.map(([id]) => [
          id,
          (m: HomeModel | null) => setDone((d) => (d[id] === m ? d : { ...d, [id]: m })),
        ]),
      ),
    [],
  );
  // a league that takes too long doesn't hold up the rest (its record still shows when it comes)
  useEffect(() => {
    if (!next) return;
    const id = next[0];
    const t = window.setTimeout(() => setDone((d) => (id in d ? d : { ...d, [id]: null })), 25_000);
    return () => window.clearTimeout(t);
  }, [next]);
  const mounted = PROBES.filter(
    ([id]) => id in done || waiting.slice(0, 2).some(([w]) => w === id),
  );
  // the lacrosse models' 2026 season counts like every other league's (seasons, never added across years)
  const list = useMemo(
    () => [
      ...PROBES.map(([id]) => done[id]).filter((m): m is HomeModel => Boolean(m)),
      ...(models.data?.models ?? []),
    ],
    [done, models.data],
  );
  const pending = PROBES.length - Object.keys(done).length;
  // never count up league by league (owner): show the whole total only once every league is in, and
  // until then the last complete total from this browser (so a return visit starts at the real value)
  const complete = pending === 0 && !models.isLoading;
  // read after the first render (the server has no saved copy, and both renders must match)
  const [saved, setSaved] = useState<HomeModel[] | null>(null);
  useEffect(() => setSaved(readSavedModels()), []);
  useEffect(() => {
    if (complete && list.length) writeSavedModels(list);
  }, [complete, list]);
  const shown = complete ? list : saved;
  // lacrosse, in season: only its bets are missing from the records above
  const [lax, setLax] = useState<Record<string, TopBet[]>>({});
  const month = new Date().getMonth() + 1;
  const laxOn = LAX_PROBES.filter(([, , months]) => complete && months.includes(month));
  const laxReport = useMemo(
    () =>
      Object.fromEntries(
        LAX_PROBES.map(([id]) => [
          id,
          (b: TopBet[]) => setLax((d) => (d[id] === b ? d : { ...d, [id]: b })),
        ]),
      ),
    [],
  );
  const bets = useMemo(
    () => [...(shown ?? []).flatMap((m) => m.bets ?? []), ...Object.values(lax).flat()],
    [shown, lax],
  );
  const betsReady = complete && laxOn.every(([id]) => id in lax);
  const probes = [
    ...mounted.map(([id, Probe]) => <Probe key={id} report={reporters[id]} />),
    ...laxOn.map(([id, Probe]) => <Probe key={`${id}-bets`} report={laxReport[id]} />),
  ];
  return { probes, shown, complete, bets, betsReady };
}
