/** Shared by the Fantasy tab's Team and Players views. */
import { PllLogo } from "@/components/pll/PllBits";
import { teamOf } from "@/lib/pll/pll";
import { usePllSeason } from "@/lib/pll/use-pll";

/** "12", "16.3", "−3". */
export const points = (n: number) =>
  (Number.isInteger(n) ? String(n) : n.toFixed(1)).replace("-", "−");

/** A club's logo that season. */
export function FantasyLogo({ season, team }: { season: number; team: string }) {
  const q = usePllSeason(season);
  return <PllLogo team={teamOf(q.data, team)} />;
}
