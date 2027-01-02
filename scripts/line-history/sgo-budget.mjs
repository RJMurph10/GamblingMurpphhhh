/**
 * Who gets the month's SportsGameOdds events (free plan: 2,500, one per game per pull).
 *
 * In December everything but football stopped at a fixed 350 left, which came on Dec 18 with 19 days to go: no NBA
 * prices from other books, no men's college player props, no NHL period lines until the reset (Jan 6). So each job now
 * leaves what the jobs ahead of it need for the days that are left, which shrinks as the reset gets closer.
 *
 * Order: football, NBA, NHL, halftime lines, then men's college basketball, which by then has a daily share of
 * what's over (a big Saturday can take up to two and a half of them).
 */

/** The plan's month starts over on the 6th (UTC): usage went from 2,480 to 203 on Dec 6, 2026. */
export const RESET_DAY = 6;
/** Never go below this: usage can be a little behind. */
const MARGIN = 20;
const DAY = 86_400_000;

const between = (d, from, to) => {
  const k = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  return from <= to ? k >= from && k <= to : k >= from || k <= to;
};
/** Events a day each job uses in its season (December 2026), first in line first. Football: a few a day in the playoffs. */
export const NEEDS = [
  ["football", 20, (d) => between(d, 901, 110)],
  ["football", 6, (d) => between(d, 111, 214)],
  ["nba", 10, (d) => between(d, 1020, 620)],
  ["nhl", 14, (d) => between(d, 1001, 430)],
  ["halftime", 8, (d) => between(d, 901, 620)],
  ["college", 0, () => true],
];

/** When the month starts over next. */
export function resetAfter(now) {
  const d = new Date(now);
  const at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), RESET_DAY);
  return at > now ? at : Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, RESET_DAY);
}
export const daysLeft = (now) => Math.max(1, Math.ceil((resetAfter(now) - now) / DAY));

/** What a job must leave for the ones ahead of it until the reset (or only the next `days`). */
export function reserveFor(job, now, days = daysLeft(now)) {
  const ahead = NEEDS.slice(
    0,
    NEEDS.findIndex(([j]) => j === job),
  );
  let sum = MARGIN;
  for (let i = 0; i < Math.min(days, daysLeft(now)); i += 1)
    for (const [, perDay, on] of ahead) if (on(new Date(now + i * DAY))) sum += perDay;
  return sum;
}

/** Events a job may use now. `left` null (the usage page didn't answer): a small safe number. */
export function roomFor(job, left, now) {
  if (left == null) return 15;
  const over = left - reserveFor(job, now);
  if (over <= 0) return 0;
  return job === "college" ? Math.min(over, Math.ceil((2.5 * over) / daysLeft(now))) : over;
}

/** When the NBA has none left: the few games with one of our top picks, unless football needs them in the next 3 days. */
export const picksRoom = (left, now) =>
  left == null ? 0 : Math.max(0, Math.min(4, left - reserveFor("nba", now, 3)));
