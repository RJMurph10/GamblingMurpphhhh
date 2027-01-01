import { loadNfl, seasonGames, nflLeads, historyOf, addPicks, norm } from "./pl.mjs";
const T = {};
for (const y of [2024, 2025]) {
  const ctx = await loadNfl(y);
  const fin = await seasonGames(`site/nfl/${y}`);
  for (const g of fin)
    for (const r of g.props ?? [])
      if (y === 2025) {
        r[4] ??= -115;
        r[5] ??= -115;
      }
  const rows = historyOf(fin);
  const res = (n, m, d) =>
    rows(n, m, d)
      .map((r) => r[2 + 0])
      .filter((v) => v != null);
  const picks = addPicks({
    prev: [],
    league: "nfl",
    upcoming: fin,
    leadsOf: (g, row) => nflLeads(g, row, ctx, res, false),
    now: new Date(0),
  });
  const by = new Map(fin.map((g) => [String(g.id), g]));
  for (const p of picks) {
    const wk = Number(ctx.game(p.id)?.week);
    const row = by.get(p.id).props.find((r) => r[2] === p.market && norm(r[0]) === norm(p.player));
    const a = row?.[6];
    if (a == null || a === p.line) continue;
    const w = p.side === "under" ? a < p.line : a > p.line;
    const k = p.lead;
    const post = wk > 18;
    T[k] ??= { reg: [0, 0, 0], post: [0, 0, 0] };
    const t = T[k][post ? "post" : "reg"];
    t[w ? 0 : 1]++;
    t[2] += w ? (p.price > 0 ? p.price / 100 : 100 / -p.price) : -1;
    if (post) console.log(y, wk, p.player, p.lead, p.side, p.line, p.price, a, w ? "W" : "L");
  }
}
for (const [k, v] of Object.entries(T))
  console.log(
    k.padEnd(18),
    "reg",
    v.reg.map((x) => +x.toFixed(1)).join(" "),
    "| post",
    v.post.map((x) => +x.toFixed(1)).join(" "),
  );
