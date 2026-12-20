// One-off: which NCAA game feeds carry college lacrosse play-by-play / scoring summaries.
// node scripts/clax/pbp-probe.mjs <id> [<id>...] → prints what each URL returns.
const HEADERS = { "user-agent": "Mozilla/5.0 (GamblingNFL research)", accept: "*/*" };
const ids = process.argv.slice(2);
const feeds = ["gameInfo", "boxscore", "pbp", "scoringSummary", "teamStats"];
async function get(url) {
  try {
    const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(20_000) });
    return { status: r.status, text: r.ok ? await r.text() : "" };
  } catch (e) {
    return { status: String(e), text: "" };
  }
}
for (const id of ids) {
  console.log(`\n===== ${id}`);
  for (const f of feeds) {
    const { status, text } = await get(`https://data.ncaa.com/casablanca/game/${id}/${f}.json`);
    console.log(`-- casablanca ${f}: ${status} ${text.length}b`);
    if (text) console.log(text.slice(0, f === "pbp" || f === "scoringSummary" ? 1500 : 400).replace(/\s+/g, " "));
  }
  const page = await get(`https://www.ncaa.com/game/${id}/play-by-play`);
  console.log(`-- ncaa.com page: ${page.status} ${page.text.length}b`);
  const metas = [...new Set([...page.text.matchAll(/meta=([A-Za-z_]+)/g)].map((m) => m[1]))];
  if (metas.length) console.log("page queries:", metas.join(", "));
  const hashes = [...new Set([...page.text.matchAll(/"sha256Hash"\s*:\s*"([0-9a-f]{64})"/g)].map((m) => m[1]))];
  if (hashes.length) console.log("page hashes:", hashes.join(", "));
  if (id === ids[0]) {
    // look for the gamecenter's query names and hashes in the page's scripts
    const srcs = [...page.text.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
    console.log("scripts:", srcs.length);
    for (const s of srcs) {
      const u = s.startsWith("http") ? s : `https://www.ncaa.com${s}`;
      const js = await get(u);
      const hits = [...js.text.matchAll(/(Gamecenter|PlayByPlay|Pbp|ScoringSummary|Boxscore)[A-Za-z_]{0,40}/g)].map((m) => m[0]);
      if (hits.length) {
        console.log(`  ${u}: ${[...new Set(hits)].slice(0, 30).join(", ")}`);
        for (const m of js.text.matchAll(/.{0,120}[0-9a-f]{64}.{0,60}/g)) console.log("   ", m[0].slice(0, 260));
      }
    }
  }
}
