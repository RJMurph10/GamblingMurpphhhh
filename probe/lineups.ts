import { onCourt, estimateShotClock } from "@/lib/nba/nba-live";
const ids = process.argv.slice(2);
for (const id of ids) {
  const j: any = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${id}`, { headers: { "User-Agent": "Mozilla/5.0" } })).json();
  const box = (j.boxscore.players ?? []).map((t: any) => ({ teamId: String(t.team.id), players: t.statistics[0].athletes.map((a: any) => ({ id: String(a.athlete.id), starter: !!a.starter })) }));
  const plays = (j.plays ?? []).map((p: any) => ({ id: String(p.id), period: p.period.number, clock: p.clock.displayValue, text: p.text ?? "", teamId: p.team?.id ? String(p.team.id) : undefined, awayScore: null, homeScore: null, scoring: !!p.scoringPlay, scoreValue: p.scoreValue ?? 0, kind: p.type?.text, who: (p.participants ?? []).map((a: any) => String(a.athlete?.id ?? "")).filter(Boolean), shooting: !!p.shootingPlay }));
  let subs = 0, subBad = 0, acts = 0, actBad = 0, sizes = 0;
  const badEx: string[] = [];
  for (let i = 0; i < plays.length; i++) {
    const p = plays[i];
    const floor = onCourt(plays.slice(0, i), box);
    const all = [...floor.values()].flat();
    if ([...floor.values()].some((f) => f.length !== 5)) sizes++;
    if (p.kind === "Substitution" && p.who.length === 2) { subs++; if (!all.includes(p.who[1])) { subBad++; if (badEx.length < 4) badEx.push(`P${p.period} ${p.clock} ${p.text}`); } }
    else if (p.who[0] && /shot|rebound|free throw|turnover/i.test(p.kind ?? "")) { acts++; if (!all.includes(p.who[0])) actBad++; }
  }
  console.log("PROBE", id, j.header.competitions[0].status.type.description, `subs ${subs} out-not-on-floor ${subBad} | actions ${acts} actor-not-on-floor ${actBad} | not-5 ${sizes}`);
  for (const b of badEx) console.log("PROBE   ", b);
}
