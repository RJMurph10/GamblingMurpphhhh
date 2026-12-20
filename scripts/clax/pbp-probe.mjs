// One-off: find how ncaa.com's game center asks for lacrosse play-by-play, then try it.
const HEADERS = { "user-agent": "Mozilla/5.0 (GamblingNFL research)", accept: "*/*" };
const get = async (u) => {
  try {
    const r = await fetch(u, { headers: HEADERS, signal: AbortSignal.timeout(20_000) });
    return { status: r.status, text: await r.text() };
  } catch (e) {
    return { status: String(e), text: "" };
  }
};
const files = [
  "https://www.ncaa.com/modules/custom/casablanca_gamecenter/pkg/gc-game.min.js?v=master-10490",
  "https://www.ncaa.com/modules/custom/casablanca_ui/dist/connected.js?v=master-10490",
];
const names = ["GamecenterPbpGenericById_web", "GamecenterScoringSummaryById_web", "GamecenterBoxscoreLacrosseById_web", "GamecenterGameById_web"];
for (const f of files) {
  const { text } = await get(f);
  console.log(`\n##### ${f} ${text.length}b`);
  for (const n of names) {
    let i = text.indexOf(n);
    let k = 0;
    while (i >= 0 && k < 3) {
      console.log(`--- ${n} @${i}:`, text.slice(Math.max(0, i - 400), i + 400).replace(/\s+/g, " "));
      i = text.indexOf(n, i + 1);
      k++;
    }
  }
  for (const m of text.matchAll(/.{0,100}(sha256Hash|persistedQuery|sdataprod).{0,200}/g)) console.log("~~", m[0]);
}
