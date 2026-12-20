// One-off: dump one game's lacrosse box score and team stats from ncaa.com's game center.
const H = { "user-agent": "Mozilla/5.0 (GamblingNFL research)", accept: "*/*" };
const get = async (u) => (await fetch(u, { headers: H })).text();
const id = process.argv[2];
const page = await get(`https://www.ncaa.com/game/${id}`);
const names = [...new Set([...page.matchAll(/"(NCAA_GetGamecenter[A-Za-z]*Lacrosse[A-Za-z]*_web|NCAA_GetGamecenterTeamStats[A-Za-z]*_web)"\s*:\s*"([0-9a-f]{64})"/g)].map((m) => `${m[1]}=${m[2]}`))];
console.log(names.join("\n"));
for (const n of names) {
  const [q, h] = n.split("=");
  if (!/Lacrosse/.test(q)) continue;
  const u = `https://sdataprod.ncaa.com/?meta=${q}&extensions=${encodeURIComponent(JSON.stringify({ persistedQuery: { version: 1, sha256Hash: h } }))}&variables=${encodeURIComponent(JSON.stringify({ contestId: id, staticTestEnv: null }))}`;
  const t = await get(u);
  console.log(`\n##### ${q} ${t.length}b`);
  // shorten: keep the first two players of each team, then everything else
  const j = JSON.parse(t);
  const b = j?.data?.boxscore;
  if (b?.teamBoxscore) for (const tb of b.teamBoxscore) tb.playerStats = [...tb.playerStats.slice(0, 2), ...tb.playerStats.filter((p) => p.goalie || p.faceoffs).slice(0, 2)];
  console.log(JSON.stringify(j));
}
