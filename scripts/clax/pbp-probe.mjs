// One-off: read the game center's query hashes from an ncaa.com game page, then ask for lacrosse
// play-by-play, scoring summaries and box scores on sample games across seasons.
const HEADERS = { "user-agent": "Mozilla/5.0 (GamblingNFL research)", accept: "*/*" };
const get = async (u) => {
  try {
    const r = await fetch(u, { headers: HEADERS, signal: AbortSignal.timeout(20_000) });
    return { status: r.status, text: await r.text() };
  } catch (e) {
    return { status: String(e), text: "" };
  }
};
const page = (await get("https://www.ncaa.com/game/6599996")).text;
const hashOf = (name) => {
  const m = new RegExp(`"${name}"\\s*:\\s*"([0-9a-f]{64})"`).exec(page);
  return m?.[1];
};
const Q = ["NCAA_GetGamecenterPbpGenericById_web", "NCAA_GetGamecenterScoringSummaryById_web", "NCAA_GetGamecenterBoxscoreLacrosseById_web"];
for (const q of Q) console.log(q, hashOf(q) ?? "NOT FOUND");
const host = /"gqlHost"\s*:\s*"([^"]+)"/.exec(page)?.[1]?.replace(/\\\//g, "/") ?? "https://sdataprod.ncaa.com";
console.log("host", host);
const ids = process.argv.slice(2);
for (const id of ids) {
  console.log(`\n===== ${id}`);
  for (const q of Q) {
    const h = hashOf(q);
    if (!h) continue;
    const u = `${host}?meta=${q}&extensions=${encodeURIComponent(JSON.stringify({ persistedQuery: { version: 1, sha256Hash: h } }))}&variables=${encodeURIComponent(JSON.stringify({ contestId: String(id), staticTestEnv: null }))}`;
    const { status, text } = await get(u);
    const plays = (text.match(/"playText"|"eventDescription"|"description"/g) ?? []).length;
    console.log(`-- ${q.replace("NCAA_GetGamecenter", "").replace("ById_web", "")}: ${status} ${text.length}b plays~${plays}`);
    console.log("   ", text.slice(0, id === ids[0] ? 2500 : 500).replace(/\s+/g, " "));
  }
}
