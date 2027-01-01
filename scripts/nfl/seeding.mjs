/**
 * NFL playoff seeds from a season's results, and what a week's games can still change.
 *
 * Seeds use the league's tiebreakers in order: head to head, division record, common games, conference record,
 * strength of victory, strength of schedule (the wild card's own order, one team a division at a time). The points
 * steps after those can't be known before games are played, so point difference so far stands in for them.
 */
const DIVS = {
  "AFC East": ["BUF", "MIA", "NE", "NYJ"],
  "AFC North": ["BAL", "CIN", "CLE", "PIT"],
  "AFC South": ["HOU", "IND", "JAX", "TEN"],
  "AFC West": ["DEN", "KC", "LAC", "LV"],
  "NFC East": ["DAL", "NYG", "PHI", "WAS"],
  "NFC North": ["CHI", "DET", "GB", "MIN"],
  "NFC South": ["ATL", "CAR", "NO", "TB"],
  "NFC West": ["ARI", "LA", "SEA", "SF"],
};
export const TEAMS = Object.values(DIVS).flat();
const N = TEAMS.length;
const IDX = new Map(TEAMS.map((t, i) => [t, i]));
const DIV = TEAMS.map((_, i) => Math.floor(i / 4));
const CONF = TEAMS.map((_, i) => Math.floor(i / 16));
const RENAMED = { OAK: "LV", SD: "LAC", STL: "LA", LAR: "LA", WSH: "WAS", JAC: "JAX" };
/** nflverse's abbreviation, whatever the year or source. */
export const teamKey = (t) => RENAMED[t] ?? t;

const range = (from, n) => Array.from({ length: n }, (_, i) => from + i);
const DIV_TEAMS = range(0, 8).map((d) => range(d * 4, 4));
const CONF_TEAMS = [range(0, 16), range(16, 16)];
const EPS = 1e-9;

/** Seeder for a season: `done` = finished games [{ home, away, margin }], `left` = games to play [{ home, away }]. */
export function seeder(done, left, seeds = 7) {
  const win = new Float64Array(N * N);
  const met = new Float64Array(N * N);
  const diff = new Float64Array(N);
  const W = new Float64Array(N);
  const G = new Float64Array(N);
  const add = (w, l, r = 1) => {
    win[w * N + l] += r;
    win[l * N + w] += 1 - r;
    W[w] += r;
    W[l] += 1 - r;
  };
  const play = (h, a) => {
    met[h * N + a] += 1;
    met[a * N + h] += 1;
    G[h] += 1;
    G[a] += 1;
  };
  for (const g of done) {
    const h = IDX.get(teamKey(g.home));
    const a = IDX.get(teamKey(g.away));
    play(h, a);
    if (g.margin === 0) add(h, a, 0.5);
    else if (g.margin > 0) add(h, a);
    else add(a, h);
    diff[h] += g.margin;
    diff[a] -= g.margin;
  }
  const games = left.map((g) => [IDX.get(teamKey(g.home)), IDX.get(teamKey(g.away))]);
  for (const [h, a] of games) play(h, a);

  const pct = (i) => W[i] / G[i];
  const vs = (i, opps) => {
    let w = 0;
    let g = 0;
    for (const o of opps) {
      w += win[i * N + o];
      g += met[i * N + o];
    }
    return g ? w / g : null;
  };
  const sched = (i, beaten) => {
    let w = 0;
    let g = 0;
    for (let o = 0; o < N; o++) {
      const k = (beaten ? win : met)[i * N + o];
      if (k) {
        w += k * W[o];
        g += k * G[o];
      }
    }
    return g ? w / g : 0;
  };
  const headToHead = (group) => {
    const v = group.map((i) =>
      vs(
        i,
        group.filter((j) => j !== i),
      ),
    );
    return v.includes(null) ? null : v;
  };
  const sweep = (group) => {
    if (group.length === 2) return headToHead(group);
    for (const all of [true, false])
      for (const i of group) {
        const others = group.filter((j) => j !== i);
        if (!others.every((j) => met[i * N + j] > 0)) continue;
        if (others.every((j) => win[i * N + j] === (all ? met[i * N + j] : 0)))
          return group.map((j) => ((j === i) === all ? 1 : 0));
      }
    return null;
  };
  const common = (min) => (group) => {
    const opps = range(0, N).filter(
      (o) => !group.includes(o) && group.every((i) => met[i * N + o]),
    );
    if (group.some((i) => opps.reduce((s, o) => s + met[i * N + o], 0) < min)) return null;
    return group.map((i) => vs(i, opps));
  };
  const each = (f) => (group) => group.map(f);
  const conf = each((i) =>
    vs(
      i,
      CONF_TEAMS[CONF[i]].filter((j) => j !== i),
    ),
  );
  const last = [each((i) => sched(i, true)), each((i) => sched(i, false)), each((i) => diff[i])];
  const DIVISION = [
    headToHead,
    each((i) =>
      vs(
        i,
        DIV_TEAMS[DIV[i]].filter((j) => j !== i),
      ),
    ),
    common(1),
    conf,
    ...last,
  ];
  const WILD = [sweep, conf, common(4), ...last];

  const best = (group, wild) => {
    if (group.length === 1) return group[0];
    if (wild) {
      const byDiv = new Map();
      for (const i of group) byDiv.set(DIV[i], [...(byDiv.get(DIV[i]) ?? []), i]);
      if (byDiv.size < group.length) {
        const firsts = [...byDiv.values()].map((d) => best(d, false));
        return best(firsts, true);
      }
    }
    for (const step of wild ? WILD : DIVISION) {
      const v = step(group);
      if (!v) continue;
      const top = Math.max(...v.map((x) => x ?? -1));
      const keep = group.filter((_, k) => (v[k] ?? -1) > top - EPS);
      if (keep.length < group.length) return best(keep, wild);
    }
    return group[0];
  };
  const order = (list, wild, n) => {
    const rest = [...list];
    const out = [];
    while (rest.length && out.length < n) {
      const top = Math.max(...rest.map(pct));
      const b = best(
        rest.filter((i) => pct(i) > top - EPS),
        wild,
      );
      out.push(b);
      rest.splice(rest.indexOf(b), 1);
    }
    return out;
  };

  return {
    games: games.length,
    /** Seed by team index (0 = misses) when bit k of `mask` says home won left[k]. Written into `out` at `at`. */
    run(mask, out, at = 0) {
      for (let k = 0; k < games.length; k++) {
        const [h, a] = games[k];
        if ((mask >> k) & 1) add(h, a);
        else add(a, h);
      }
      for (let i = 0; i < N; i++) out[at + i] = 0;
      for (const c of [0, 1]) {
        const winners = range(c * 4, 4).map((d) => order(DIV_TEAMS[d], false, 1)[0]);
        const field = [
          ...order(winners, true, 4),
          ...order(
            CONF_TEAMS[c].filter((i) => !winners.includes(i)),
            true,
            seeds - 4,
          ),
        ];
        field.forEach((t, k) => (out[at + t] = k + 1));
      }
      for (let k = 0; k < games.length; k++) {
        const [h, a] = games[k];
        const [w, l] = (mask >> k) & 1 ? [h, a] : [a, h];
        win[w * N + l] -= 1;
        W[w] -= 1;
      }
    },
  };
}

/**
 * Every way the last week can go (each game a win for one side; ties left out): for each team playing, the seeds it
 * can still get, and how often its own result changes its seed, counting every outcome of the other games.
 * `locked`: one seed whatever happens. `free`: its own result never matters.
 */
export function finalWeek(done, left, seeds = 7) {
  const s = seeder(done, left, seeds);
  const total = 2 ** s.games;
  const all = new Uint8Array(total * N);
  for (let m = 0; m < total; m++) s.run(m, all, m * N);
  return left.flatMap((g, k) =>
    [g.home, g.away].map((team) => {
      const i = IDX.get(teamKey(team));
      const can = new Set();
      const wins = new Set();
      const losses = new Set();
      let moves = 0;
      for (let m = 0; m < total; m++) {
        const x = all[m * N + i];
        can.add(x);
        const won = ((m >> k) & 1) === (team === g.home ? 1 : 0);
        (won ? wins : losses).add(x);
        if (!((m >> k) & 1) && x !== all[(m | (1 << k)) * N + i]) moves++;
      }
      const sorted = (v) => [...v].sort((a, b) => (a || 99) - (b || 99));
      return {
        team,
        seeds: sorted(can),
        ifWin: sorted(wins),
        ifLose: sorted(losses),
        matters: moves / (total / 2),
        clinched: !can.has(0),
        out: can.size === 1 && can.has(0),
        locked: can.size === 1 && !can.has(0),
        free: moves === 0,
      };
    }),
  );
}
