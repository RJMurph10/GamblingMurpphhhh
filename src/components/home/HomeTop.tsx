/** The bet of the day and the rest of today's top 3 on the home page; the calendar's Top 10 tab has all ten. */
import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { BetOfTheDay, TopBetList } from "@/components/shared/TopBets";
import { ScoreLine } from "@/components/shared/TopScorecard";
import { useBetStatus } from "@/components/shared/use-bet-status";
import { easternDayOf } from "@/lib/shared/home-dates";
import { lockNote, PODIUM, topDays, type TopBet } from "@/lib/shared/top-bets";
import { getTopFile } from "@/lib/shared/top-bets.functions";

export function HomeTop({ bets, ready }: { bets: TopBet[]; ready: boolean }) {
  // read after the first render: the server's clock may be on another day
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const day = now ? easternDayOf(now) : null;
  const year = day?.slice(0, 4) ?? "";
  const file = useQuery({
    queryKey: ["top-bets", year],
    queryFn: () => getTopFile({ data: { year } }),
    staleTime: 5 * 60_000,
    retry: 1,
    enabled: Boolean(year),
  });
  const cur = useMemo(
    () => (now && day ? topDays(bets, file.data, now).get(day) : undefined),
    [bets, file.data, now, day],
  );
  const top = useMemo(() => (cur?.bets ?? []).slice(0, PODIUM), [cur]);
  const { bets: list, status } = useBetStatus(top, day, now);
  // nothing today: no empty box
  if (ready && !list.length) return null;
  const link = (
    <Link
      to="/calendar"
      search={{ view: "ten" }}
      className="font-mono text-[11px] text-acc hover:underline"
    >
      Top 10 →
    </Link>
  );
  if (!list.length)
    return (
      <Panel padded={false} className="mb-4">
        <PanelHeader title="Today's best bet" aside={link} />
        <p className="px-4 py-6 text-center font-mono text-[10px] uppercase tracking-wider text-faint">
          Ranking today&apos;s best bets…
        </p>
      </Panel>
    );
  return (
    <>
      <BetOfTheDay b={list[0]} s={status.get(list[0].key)} lockedAt={lockNote(cur, now)} />
      {list.length > 1 ? (
        <Panel padded={false} className="mb-4">
          <PanelHeader title="Today's top 3" aside={link} />
          <p className="px-4 pb-1 pt-2.5 text-[11px] text-faint">
            Updates all day. Each bet is set when its game starts.
          </p>
          <TopBetList bets={list.slice(1, PODIUM)} from={1} status={status} />
          <ScoreLine now={now} />
        </Panel>
      ) : null}
    </>
  );
}
