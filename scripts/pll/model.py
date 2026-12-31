"""
The GamblingPLL model: a totals model and ★ best-bet rules for PLL games, from the owner's schedules and
team-stat sheets (src/data/pll-<year>-schedule.json, pll-team-stats-<year>.json), the saved lines
(props-site lines/pll.json) and faceoff weather (props-site pll/weather.json).

    python3 scripts/pll/model.py <app dir> <props-site dir> <out-file>

Writes pll/model.json:
  model   the totals model (ridge on goals vs the posted total): features, means, SDs, weights, intercept
  games   per game with a line: [predicted total, edge vs the total, picks, every]
          every: the every-game picks like the NFL model — [predicted home margin, winner side, result,
          spread side, result, over/under, result, home spread, total] (a total best bet sets the
          over/under)
          picks: [rule, side, line, price, result, tier]; side "over"/"under"/"home"/"away"; result 1 win,
          0 loss, 0.5 push, null not played. Each past season is graded with fits on earlier seasons only.
  record  per rule and season: [wins, losses, pushes, units]
  every   every-game picks by season: winner / ats / ou → [wins, losses, pushes]

Tiers come from each rule's own record (owner, Dec 20): ★★ positive in all 4 seasons 2023-2026, ★ in
3 of 4, else lean (research doc claude/pll-model.md). Samples are small (~40 lined games a season), so
this is an early model. The rules:
  model     totals model 1+ goal off the posted total → over / under (only when no rule above applies)
  hot       85°F+ at faceoff → over
  faceoff-under  since 2024: a 10+ point faceoff gap → under (when not hot)
  altitude  Denver / Salt Lake City → under (when neither of those)
  home-dog  regular season: the listed home team as a moneyline underdog, only when a roster edge agrees
            (owner, Dec 20): its biggest one-college group is 3+ players bigger, or 15%+ less of its dressed
            roster played for it last season (a rebuilt roster). Needs both clubs' roster graphics
  faceoff   the team whose season faceoff % is 10+ points better (both 3+ games) → moneyline, when
            there's no home-dog pick
  playoff   playoffs: the moneyline favorite (when there's no faceoff pick)
"""

import json
import os
import sys
from datetime import datetime, timezone

import numpy as np

APP, SITE, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
DATA = os.path.join(APP, "src", "data")
LAMBDA = 20.0
EDGE = 1.0
HOT_F = 85
FO_GAP = 0.10
FO_FROM = 2024  # no long poles at the faceoff from 2024; the edge lost money in 2022-23
FO_UNDER = os.environ.get("FO_UNDER", "1") == "1"
FO_SETS_EVERY = os.environ.get("FO_SETS_EVERY", "1") == "1"
# when two rules want the same game, the stronger edge takes it (the college football approach), set by
# testing every order on 2023-26: home underdog beat the faceoff team head-to-head (3-2) and as a whole
# (faceoff first lost 3.6u). Totals (Dec 31, 2026): the fixed rules come first and the model last. Graded on
# earlier seasons only, the model was 28-25 (-0.2u) while hot overs, faceoff unders and altitude unders were up
# every season
SIDE_ORDER = os.environ.get("SIDE_ORDER", "home-dog,faceoff,playoff").split(",")
TOTAL_ORDER = os.environ.get("TOTAL_ORDER", "hot,faceoff-under,altitude,model").split(",")  # faceoff edge: season faceoff % 10+ points better (owner, Dec 20)
FO_GAMES = 3
ALTITUDE = ("Denver", "Salt Lake")
FEATS = ["total", "temp", "alt", "shoot", "pace"]


def load(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path) as f:
        return json.load(f)


def nick(s):
    return str(s or "").lower().split()[-1] if s else ""


weather = (load(os.path.join(SITE, "pll", "weather.json"), {}) or {}).get("games", {})
lines = (load(os.path.join(SITE, "lines", "pll.json"), {}) or {}).get("games", {})

# ---------- games (2022 on: the owner's schedules) ----------
games = []
for y in range(2022, 2031):
    s = load(os.path.join(DATA, f"pll-{y}-schedule.json"))
    if not s:
        continue
    for w in s.get("weeks", []):
        if w.get("allStar"):
            continue
        for g in w.get("games", []):
            if not g.get("espnId"):
                continue
            games.append(
                dict(
                    season=y,
                    id=str(g["espnId"]),
                    date=g["date"],
                    city=w.get("city") or "",
                    playoff=(w.get("round") or "Regular season") != "Regular season",
                    home=nick(g["home"]),
                    away=nick(g["away"]),
                    hs=g.get("homeScore"),
                    as_=g.get("awayScore"),
                )
            )
games.sort(key=lambda g: (g["date"], g["id"]))

# ---------- roster edges (the owner's roster graphics + player colleges) ----------
# home underdogs win when a roster edge agrees and are a coin flip when none does (2023-26: 23-9 vs 19-20,
# research doc claude/pll-roster-edges-vs-model.md)
COL_GAP = 3
CONT_GAP = 0.15
ROSTER_CONFIRM = os.environ.get("ROSTER_CONFIRM", "1") == "1"


def pkey(n):
    import re
    import unicodedata

    n = unicodedata.normalize("NFKD", str(n)).encode("ascii", "ignore").decode().lower()
    n = re.sub(r"[^a-z ]", "", n).replace("patrick", "pat").replace("michael", "mike").replace("thomas", "tom")
    return " ".join(n.split())


def school(c):
    return str(c).lower().replace("university of ", "").strip()


_rg = (load(os.path.join(DATA, "pll-roster-graphics.json"), {}) or {}).get("games", [])
_colleges = {}
for _n, _b in ((load(os.path.join(DATA, "pll-player-games.json"), {}) or {}).get("bios") or {}).items():
    if _b.get("college"):
        _colleges[pkey(_n)] = school(_b["college"])
for _g in (load(os.path.join(DATA, "pll-game-rosters.json"), {}) or {}).get("games", []):
    for _t in _g.get("rosters", {}).values():
        for _p in _t.get("players", []):
            if _p.get("college"):
                _colleges.setdefault(pkey(_p["name"]), school(_p["college"]))


def _rows(v):
    if isinstance(v, str):
        import ast

        v = ast.literal_eval(v)
    return v or []


_dressed = {}  # club -> [(date, set of players)]
_season_dressed = {}  # (season, club) -> every player who dressed
for _g in _rg:
    _club = nick(_g["team"])
    _ps = {pkey(r[1]) for r in _rows(_g.get("active"))}
    _dressed.setdefault(_club, []).append((_g["date"][:10], _ps))
    _season_dressed.setdefault((_g["season"], _club), set()).update(_ps)


def dressed(club, day):
    best = None
    for d, ps in _dressed.get(club, []):
        gap = abs((datetime.fromisoformat(d) - datetime.fromisoformat(day[:10])).days)
        if gap <= 1 and (best is None or gap < best[0]):
            best = (gap, ps)
    return best and best[1]


def roster_edge(g):
    """The side a roster edge favors (college group or rebuilt roster), or None; also the reason."""
    rh, ra = dressed(g["home"], g["date"]), dressed(g["away"], g["date"])
    if not rh or not ra:
        return None, None
    sides = {}

    def biggest(ps):
        c = {}
        for p in ps:
            if p in _colleges:
                c[_colleges[p]] = c.get(_colleges[p], 0) + 1
        return max(c.values()) if c else 0

    ch, ca = biggest(rh), biggest(ra)
    if abs(ch - ca) >= COL_GAP:
        sides["college"] = "home" if ch > ca else "away"
    lh, la = _season_dressed.get((g["season"] - 1, g["home"])), _season_dressed.get((g["season"] - 1, g["away"]))
    if lh and la:
        kh, ka = len(rh & lh) / len(rh), len(ra & la) / len(ra)
        if abs(kh - ka) >= CONT_GAP:
            sides["rebuilt"] = "away" if kh > ka else "home"
    return sides, (rh, ra)


# ---------- team stats per game (the owner's sheets) ----------
stats = {}
for y in range(2022, 2031):
    f = load(os.path.join(DATA, f"pll-team-stats-{y}.json"))
    if not f:
        continue
    names = [x[0] for x in f["fields"]]
    for g in f["games"]:
        stats[(g["date"], nick(g["home"]), nick(g["away"]))] = dict(zip(names, g["stats"]))


def stat_pair(g, key):
    """[home, away] for a stat, or None."""
    for k, flip in (((g["date"], g["home"], g["away"]), False), ((g["date"], g["away"], g["home"]), True)):
        st = stats.get(k)
        if st and isinstance(st.get(key), list) and len(st[key]) == 2 and None not in st[key]:
            v = st[key]
            return v[::-1] if flip else v
    return None


# ---------- lines: the saved line for the same two clubs that day (or the next, UTC) ----------
def dk(v, market, i):
    b = ((v.get("books") or {}).get("draftkings") or {}).get(market)
    return b[i] if b and len(b) > i else None


for g in games:
    g["line"] = None
    for v in lines.values():
        c = v.get("commence") or ""
        d0 = datetime.fromisoformat(g["date"] + "T00:00:00+00:00").timestamp()
        try:
            t = datetime.fromisoformat(c.replace("Z", "+00:00")).timestamp()
        except ValueError:
            continue
        if not (d0 <= t < d0 + 2 * 86400):
            continue
        h, a = nick(v.get("home")), nick(v.get("away"))
        if {h, a} != {g["home"], g["away"]}:
            continue
        flip = h != g["home"]
        lt = v.get("latest") or v.get("open") or {}
        sp, tot = lt.get("spread"), lt.get("total")
        mh, ma = lt.get("mlHome"), lt.get("mlAway")
        po, pu = dk(v, "total", 1), dk(v, "total", 2)
        if flip:
            sp = None if sp is None else -sp
            mh, ma = ma, mh
        g["line"] = dict(spread=sp, total=tot, mlh=mh, mla=ma, po=po, pu=pu)
        break
    w = weather.get(g["id"])
    g["indoor"] = bool(w and len(w) > 5 and w[5])
    g["temp"] = None if not w or g["indoor"] else w[0]

# ---------- season-to-date rates before each game ----------
sums = {}


def rates(s):
    n = s["n"]
    return dict(
        n=n,
        shoot=(s["gf"] + 12) / (s["shots"] + 40),
        pace=(s["shots"] + s["oshots"] + 80 * 2) / (n + 2),
        gf=(s["gf"] + 12 * 2) / (n + 2),
        ga=(s["ga"] + 12 * 2) / (n + 2),
        fon=s["fon"],
        fo=(s["fow"] + 20) / (s["fot"] + 40),
    )


for g in games:
    for side, team in (("h", g["home"]), ("a", g["away"])):
        g[f"{side}_r"] = rates(sums.setdefault((team, g["season"]), dict(n=0, gf=0, ga=0, shots=0, oshots=0, fon=0, fow=0, fot=0)))
    if g["hs"] is None or g["as_"] is None:
        continue
    fw = stat_pair(g, "fow")
    if fw:
        for i, team in enumerate((g["home"], g["away"])):
            s = sums[(team, g["season"])]
            s["fon"] += 1
            s["fow"] += fw[i]
            s["fot"] += fw[0] + fw[1]
    shots = stat_pair(g, "shots")
    score = stat_pair(g, "score")
    if not shots or not score:
        continue
    for i, team in enumerate((g["home"], g["away"])):
        s = sums[(team, g["season"])]
        s["n"] += 1
        s["gf"] += score[i]
        s["ga"] += score[1 - i]
        s["shots"] += shots[i]
        s["oshots"] += shots[1 - i]

temps = [g["temp"] for g in games if g["temp"] is not None]
TEMP_DEFAULT = float(np.median(temps)) if temps else 75.0


def feats(g):
    h, a = g["h_r"], g["a_r"]
    return [
        g["line"]["total"],
        72.0 if g["indoor"] else (g["temp"] if g["temp"] is not None else TEMP_DEFAULT),
        1.0 if any(c in g["city"] for c in ALTITUDE) else 0.0,
        h["shoot"] + a["shoot"],
        h["pace"] + a["pace"],
    ]


def ready(g):
    return g["line"] and g["line"]["total"] is not None and min(g["h_r"]["n"], g["a_r"]["n"]) >= 3


# The PLL cut the shot clock after a faceoff win from 52 to 32 seconds before the 2023 season (owner,
# Dec 20, 2026), which changed pace, totals and what a faceoff is worth. Earlier seasons are a different
# game: their lines are kept for the site, but the model learns and grades from 2023 on.
RULE_ERA = 2023
train = [
    g
    for g in games
    if ready(g) and g["hs"] is not None and g["as_"] is not None and g["season"] >= RULE_ERA
]


def fit(rows):
    X = np.array([feats(g) for g in rows], float)
    y = np.array([g["hs"] + g["as_"] - g["line"]["total"] for g in rows], float)
    mu, sd = X.mean(0), X.std(0) + 1e-9
    Z = (X - mu) / sd
    b = np.linalg.solve(Z.T @ Z + LAMBDA * np.eye(Z.shape[1]), Z.T @ (y - y.mean()))
    return dict(mu=mu, sd=sd, b=b, c=float(y.mean()))


def predict(m, g):
    return float(((np.array(feats(g), float) - m["mu"]) / m["sd"]) @ m["b"] + m["c"])


full = fit(train)
# a past season is graded with a model that learned only from the seasons before it, as it would have been live.
# (Until Dec 31, 2026 it left out just the season being graded, so 2024 learned from 2025 and 2026.) The first
# season has nothing to learn from: no model picks.
prior = {s: fit([g for g in train if g["season"] < s]) for s in sorted({g["season"] for g in train})[1:]}

# ---------- sides model: every game's winner and spread pick, like the NFL model ----------
# Ridge on the home team's result against the spread (margin + spread) from the gap between the two
# clubs' season-to-date rates; predicted home margin = −spread + that. Graded like the totals: earlier seasons only.
SIDE_FEATS = ["spread", "d_gf", "d_ga", "d_shoot"]
SIDE_LAMBDA = 60.0


def side_feats(g):
    h, a = g["h_r"], g["a_r"]
    return [g["line"]["spread"], h["gf"] - a["gf"], h["ga"] - a["ga"], h["shoot"] - a["shoot"]]


def side_ready(g):
    return ready(g) and g["line"]["spread"] is not None


side_train = [g for g in train if g["line"]["spread"] is not None]


def side_fit(rows):
    X = np.array([side_feats(g) for g in rows], float)
    y = np.array([g["hs"] - g["as_"] + g["line"]["spread"] for g in rows], float)
    mu, sd = X.mean(0), X.std(0) + 1e-9
    Z = (X - mu) / sd
    b = np.linalg.solve(Z.T @ Z + SIDE_LAMBDA * np.eye(Z.shape[1]), Z.T @ (y - y.mean()))
    return dict(mu=mu, sd=sd, b=b, c=float(y.mean()))


def side_predict(m, g):
    return float(((np.array(side_feats(g), float) - m["mu"]) / m["sd"]) @ m["b"] + m["c"])


side_full = side_fit(side_train)
side_prior = {s: side_fit([g for g in side_train if g["season"] < s]) for s in sorted({g["season"] for g in side_train})[1:]}


def pay(p):
    if p is None or abs(p) < 100:
        p = -115
    return 100 / abs(p) if p < 0 else p / 100


def settle(x):
    return None if x is None else (1 if x > 0 else 0 if x < 0 else 0.5)


out, record, every_rec = {}, {}, {}
for g in games:
    ln = g["line"]
    if not ln or g["season"] < RULE_ERA:  # before the 32-second shot clock: no picks, not graded
        continue
    done = g["hs"] is not None and g["as_"] is not None
    edge = None
    if ready(g):
        m = prior.get(g["season"]) if done else full
        edge = predict(m, g) if m else None
    pt = None if edge is None else ln["total"] + edge
    tot = (g["hs"] + g["as_"] - ln["total"]) if done and ln["total"] is not None else None
    picks = []
    h, a = g["h_r"], g["a_r"]
    fo_gap = h["fo"] - a["fo"] if min(h["fon"], a["fon"]) >= FO_GAMES else 0.0
    # the faceoff edge only since 2024 (no long poles at the faceoff); before that it lost money
    fo_on = g["season"] >= FO_FROM and abs(fo_gap) >= FO_GAP
    # totals: every rule that fires is a candidate; the stronger edge (TOTAL_ORDER) gets the game's pick
    hot = g["temp"] is not None and g["temp"] >= HOT_F
    alt = any(c in g["city"] for c in ALTITUDE) and not g["indoor"]
    if ln["total"] is not None:
        cand = {}
        if edge is not None and abs(edge) >= EDGE:
            cand["model"] = "over" if edge > 0 else "under"
        if hot:
            cand["hot"] = "over"
        if alt:
            cand["altitude"] = "under"
        if fo_on and FO_UNDER:
            cand["faceoff-under"] = "under"
        for rule in TOTAL_ORDER:
            if rule in cand:
                over = cand[rule] == "over"
                picks.append([rule, cand[rule], ln["total"], ln["po"] if over else ln["pu"],
                              settle(None if tot is None else (tot if over else -tot)), "★"])
                break
    # sides (moneyline): the same — one pick a game, the stronger edge (SIDE_ORDER) when two clash
    if ln["mlh"] is not None and ln["mla"] is not None and ln["mlh"] != ln["mla"]:
        home_fav = ln["mlh"] < ln["mla"]
        win = settle(None if not done else (g["hs"] - g["as_"]))

        def side_res(side):
            return win if side == "home" else (None if win is None else 1 - win if win != 0.5 else 0.5)

        cand = {}
        if not g["playoff"] and not home_fav:
            confirm, _ = roster_edge(g)
            if not ROSTER_CONFIRM or (confirm and "home" in confirm.values()):
                cand["home-dog"] = "home"
        if fo_on:
            cand["faceoff"] = "home" if fo_gap > 0 else "away"
        if g["playoff"]:
            cand["playoff"] = "home" if home_fav else "away"
        for rule in SIDE_ORDER:
            if rule in cand:
                side = cand[rule]
                picks.append([rule, side, 0, ln["mlh"] if side == "home" else ln["mla"], side_res(side), "★"])
                break
    # every-game picks (like the NFL model): winner, side against the spread, over/under; a total best
    # bet sets the over/under
    every = None
    # every game with a spread and a total gets picks; before a club's 3rd game its rates are mostly the
    # league prior, so those lean on the line
    full_edge = edge
    m = prior.get(g["season"]) if done else full
    if full_edge is None and ln["total"] is not None and m:
        full_edge = predict(m, g)
    if ln["spread"] is not None and full_edge is not None:
        edge_e = full_edge
        sm = side_prior[g["season"]] if done else side_full
        ats = side_predict(sm, g)
        pm = -ln["spread"] + ats
        win_home = pm > 0 if pm != 0 else ln["spread"] <= 0
        ats_home = ats >= 0
        over = edge_e > 0
        for p in picks:
            # side best bets are moneyline value bets (often the underdog), so they don't set the winner
            if p[1] in ("over", "under"):
                over = p[1] == "over"
        # a big faceoff edge sets the every-game winner and spread side (the faceoff team won 22-11
        # against the spread and 9-3 when the model's winner pick was the other team, 2024-26)
        if fo_on and FO_SETS_EVERY:
            win_home = ats_home = fo_gap > 0
        mar = (g["hs"] - g["as_"] + ln["spread"]) if done else None
        su = None if not done or g["hs"] == g["as_"] else int((g["hs"] > g["as_"]) == win_home)
        atsr = settle(None if mar is None else (mar if ats_home else -mar))
        our = settle(None if tot is None else (tot if over else -tot))
        every = [round(pm, 2), "home" if win_home else "away", su, "home" if ats_home else "away", atsr,
                 "over" if over else "under", our, ln["spread"], ln["total"]]
        for key, res in (("winner", su), ("ats", atsr), ("ou", our)):
            if res is None:
                continue
            r = every_rec.setdefault(key, {}).setdefault(str(g["season"]), [0, 0, 0])
            r[0 if res == 1 else 1 if res == 0 else 2] += 1
    out[g["id"]] = [None if pt is None else round(pt, 2), None if edge is None else round(edge, 2), picks, every]
    for rule, _s, _l, price, res, _t in picks:
        if res is None:
            continue
        r = record.setdefault(rule, {}).setdefault(str(g["season"]), [0, 0, 0, 0.0])
        if res == 1:
            r[0] += 1
            r[3] += pay(price)
        elif res == 0:
            r[1] += 1
            r[3] -= 1
        else:
            r[2] += 1
for rule in record.values():
    for v in rule.values():
        v[3] = round(v[3], 2)

# each rule's tier from its own record, over the seasons the rule has existed (the faceoff rules start
# in 2024, when long poles left the faceoff): positive in every one of them (at least three) → ★★,
# all but one (at least three positive) → ★, else lean. For the rest that's all four of 2023-2026 → ★★,
# three → ★ (owner, Dec 20, 2026: "16-2 is insane", the faceoff edge is a ★★ best bet).
SEASONS = ("2023", "2024", "2025", "2026")
STARTS = {"faceoff": FO_FROM, "faceoff-under": FO_FROM}
tiers = {}
for rule, seasons in record.items():
    eligible = [y for y in SEASONS if int(y) >= STARTS.get(rule, RULE_ERA)]
    won = sum(1 for y in eligible if y in seasons and seasons[y][3] > 0)
    tiers[rule] = (
        "★★" if won == len(eligible) and won >= 3 else "★" if won >= 3 and won >= len(eligible) - 1 else "lean"
    )
# their place in the order was chosen after seeing these seasons, and they're 17 and 24 bets: ★ at most for now
for rule in ("altitude", "faceoff-under"):
    if tiers.get(rule) == "★★":
        tiers[rule] = "★"
for _pt, _e, picks, _ev in out.values():
    for p in picks:
        p[5] = tiers.get(p[0], p[5])

os.makedirs(os.path.dirname(OUT) or ".", exist_ok=True)
with open(OUT, "w") as f:
    json.dump(
        dict(
            updated=datetime.now(timezone.utc).isoformat(timespec="seconds"),
            model=dict(
                features=FEATS,
                mean=[round(float(v), 4) for v in full["mu"]],
                sd=[round(float(v), 4) for v in full["sd"]],
                weights=[round(float(v), 4) for v in full["b"]],
                intercept=round(full["c"], 4),
                trainedOn=len(train),
                sides=dict(
                    features=SIDE_FEATS,
                    mean=[round(float(v), 4) for v in side_full["mu"]],
                    sd=[round(float(v), 4) for v in side_full["sd"]],
                    weights=[round(float(v), 4) for v in side_full["b"]],
                    intercept=round(side_full["c"], 4),
                ),
                rules=dict(edge=EDGE, hotF=HOT_F, foGap=FO_GAP),
            ),
            games=out,
            record=record,
            tiers=tiers,
            every=every_rec,
        ),
        f,
        separators=(",", ":"),
    )
print(f"PLL model: trained on {len(train)} games; {len(out)} games with a line; tiers {tiers}")
for key, seasons in every_rec.items():
    w = sum(v[0] for v in seasons.values())
    l = sum(v[1] for v in seasons.values())
    by = " | ".join(f"{y} {v[0]}-{v[1]}" for y, v in sorted(seasons.items()))
    print(f"  every game {key:6s} {w}-{l} ({100 * w / max(w + l, 1):.1f}%)  {by}")
for rule, seasons in sorted(record.items()):
    w = sum(v[0] for v in seasons.values())
    l = sum(v[1] for v in seasons.values())
    u = sum(v[3] for v in seasons.values())
    by = " | ".join(f"{y} {v[0]}-{v[1]} {v[3]:+.1f}" for y, v in sorted(seasons.items()))
    print(f"  {rule:9s} {w}-{l} {u:+.1f}u ({100 * u / max(w + l, 1):+.1f}%)  {by}")
