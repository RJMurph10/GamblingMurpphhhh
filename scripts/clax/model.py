"""
The GamblingCLAX model: men's college lacrosse totals model and ★ best-bet rules, built from the saved
season files (props-site clax/): games (ncaa-<year>.json), DraftKings lines and prices (lines-<year>.json),
faceoff weather (weather-<year>.json), venues (venues-<year>.json, for indoor games) and the NCAA
play-by-play (pbp/<year>/<id>.json).

    python3 scripts/clax/model.py <saved-dir> <out-file>

Writes clax/model-v2.json (model.json was the first version, before the tiers):
  model   the totals model (ridge on goals vs the posted total): feature names, means, SDs, weights,
          intercept, and the priors used to shrink each team's season-to-date rates
  games   per lined game: [predicted total, model edge vs the total (goals), picks, every]
          every: the every-game picks like the NFL model — [predicted home margin, winner side, result,
          spread side, result, over/under, result] (a best bet on the game sets its side)
          picks: [rule, side, line, price, result] — side "over"/"under"/"home"/"away"; result 1 win,
          0 loss, 0.5 push, null not played. Each past season uses predictions learned from
          earlier seasons only.
  teams   each team's current-season rates (for the site to predict games with no saved line yet)
  record  per rule and season: wins, losses, pushes, units at the posted price
  every   every-game picks by season: winner / ats / ou → [wins, losses, pushes]

Rules (research: GamblingNFL project doc claude/clax-model.md; every one positive in 2023-2026):
  cold     faceoff temperature under 45°F, outdoors → under
  shooting both teams' season shooting % adds to 0.60+ (both 4+ games with stats) → under
  luck     the underdog's PDO (shooting % + save %) is 0.04+ below the favorite's → underdog spread
  model    the totals model is 1+ goal off the posted total → over / under
Added Dec 20 (owner): every home underdog (★★, replaces the unlucky home dog; the home dogs the luck filter
dropped made money all four seasons too) and the altitude over (★★: Denver, Colorado Springs, Salt Lake
City, a sea-level visitor, 45°F+ at faceoff; research doc claude/clax-faceoff-travel-altitude.md).
"""

import glob
import json
import os
import re
import sys
from datetime import datetime, timezone

import numpy as np

SAVED, OUT = sys.argv[1], sys.argv[2]
C = os.path.join(SAVED, "clax")
FIRST_LINES = 2023
LAMBDA = 50.0
COLD_F = 45
SHOOTING = 0.60
LUCK = 0.04
EDGE = 1.0
STAR_EDGE = 1.5
# altitude (4,000+ ft): where the game is played, by place, else the home school's town; a visiting team
# from altitude doesn't count (it's used to it)
ALTITUDE = re.compile(r"denver|colorado springs|air force|usaf|salt lake", re.I)
ALTITUDE_TEAMS = {"air-force", "denver", "utah"}

# indoor venues by name (the dome, field houses); a game there has no weather
INDOOR = re.compile(
    r"dome|field ?house|fieldhouse|loftus|holuba|glick|oosterbaan|indoor|bubble|bank stadium|ford field|lucas oil",
    re.I,
)


# Indoor games: a named dome or field house (the NCAA names the venue for only about half of 2024-26
# games), any Syracuse home game (the JMA Wireless Dome), and the games Dan Arestia's sheets note as
# moved indoors (src/data/clax/indoor-games.json; his notes start in 2026). Kept in step with
# indoorGame in src/lib/clax/clax.ts.
INDOOR_HOMES = {"syracuse"}
_here = os.path.dirname(os.path.abspath(__file__))
_moved = os.path.join(_here, "..", "..", "src", "data", "clax", "indoor-games.json")
MOVED_INDOORS = set((json.load(open(_moved)).get("games") or {}).keys()) if os.path.exists(_moved) else set()


def is_indoor(gid, home, venue):
    return bool(gid in MOVED_INDOORS or home in INDOOR_HOMES or (venue and INDOOR.search(venue)))


def load(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path) as f:
        return json.load(f)


def clean(plays):
    """The NCAA feed repeats plays: keep one of each period+clock+text and one goal per score."""
    seen, scores, out = set(), set(), []
    for p in plays:
        k = (p[0], p[1], p[3])
        if k in seen:
            continue
        seen.add(k)
        if p[3].startswith("GOAL") and p[4] is not None:
            s = (p[4], p[5])
            if s in scores:
                continue
            scores.add(s)
        out.append(p)
    return out


KEYS = ["g", "sh", "sog", "sv", "gb", "to", "ct", "fo", "clg", "clt", "pen", "mug"]


def team_stats(plays):
    t = [dict.fromkeys(KEYS, 0) for _ in (0, 1)]
    for _per, _clk, side, text, _h, _a in plays:
        if side not in (0, 1):
            continue
        o, s = 1 - side, t[side]
        if re.match(r"GOAL\b", text, re.I):
            s["g"] += 1
            s["sh"] += 1
            s["sog"] += 1
            if "MAN-UP" in text.upper():
                s["mug"] += 1
        elif re.match(r"Shot\b", text, re.I):
            s["sh"] += 1
            if re.search(r"SAVE ", text, re.I):
                s["sog"] += 1
                t[o]["sv"] += 1
        elif re.match(r"Turnover", text, re.I):
            s["to"] += 1
            if "caused by" in text:
                t[o]["ct"] += 1
        elif re.match(r"Faceoff", text, re.I):
            s["fo"] += 1
        elif re.match(r"Clear attempt", text, re.I):
            s["clt"] += 1
            if re.search("good", text, re.I):
                s["clg"] += 1
        elif re.match(r"Penalty", text, re.I):
            s["pen"] += 1
        s["gb"] += len(re.findall(r"Ground ball pickup", text, re.I))
    return t  # [away, home]


# ---------- games ----------
games = []
years = sorted(int(m.group(1)) for f in glob.glob(f"{C}/ncaa-*.json") if (m := re.search(r"ncaa-(\d{4})", f)))
for y in years:
    season = load(f"{C}/ncaa-{y}.json")
    rows = season["games"] if isinstance(season, dict) else season
    lines = load(f"{C}/lines-{y}.json", {})
    wfile = load(f"{C}/weather-{y}.json", {}) or {}
    weather = wfile.get("games", {})
    forecast = wfile.get("forecast", {})  # upcoming games: the faceoff-hour forecast
    venues = (load(f"{C}/venues-{y}.json", {}) or {}).get("games", {})
    for r in rows:
        gid = str(r[0])
        line = (lines.get("games") or {}).get(gid)
        price = (lines.get("prices") or {}).get(gid) or [None] * 4
        w = weather.get(gid) or (forecast.get(gid) if r[2] != "final" else None)
        place = (r[12] if len(r) > 12 else None) or (lines.get("places") or {}).get(gid)
        v = venues.get(gid)
        pbp = load(f"{C}/pbp/{y}/{gid}.json")
        plays = clean(pbp.get("plays") or []) if pbp else []
        games.append(
            dict(
                season=y,
                id=gid,
                date=r[1],
                state=r[2],
                home=r[3],
                away=r[6],
                hs=r[4],
                as_=r[7],
                spread=line[0] if line else None,
                total=line[1] if line else None,
                price=price,
                temp=w[0] if w else None,
                indoor=is_indoor(gid, r[3], v[0] if v else None),
                venue=v[0] if v else None,
                altitude=r[6] not in ALTITUDE_TEAMS
                and (bool(ALTITUDE.search(place)) if place else r[3] in ALTITUDE_TEAMS),
                stats=team_stats(plays) if len(plays) >= 20 else None,
            )
        )
games.sort(key=lambda g: (g["date"], g["id"]))

# ---------- season-to-date sums, before each game ----------
PRIOR = dict(gf=(12.5, 3), ga=(12.5, 3), pace=(82, 3), to=(13, 3), ct=(7, 3), gb=(31, 3), pen=(3.5, 3))
sums = {}  # (team, season) → running sums


def blank():
    return dict(n=0, ns=0, gf=0, ga=0, **{f"f_{k}": 0 for k in KEYS}, **{f"a_{k}": 0 for k in KEYS})


def rates(s):
    n, ns = s["n"], s["ns"]
    return dict(
        n=n,
        ns=ns,
        gf=(s["gf"] + 12.5 * 3) / (n + 3),
        ga=(s["ga"] + 12.5 * 3) / (n + 3),
        fo=(s["f_fo"] + 20) / (s["f_fo"] + s["a_fo"] + 40),
        sv=(s["f_sv"] + 60) / (s["f_sv"] + s["a_g"] + 120),
        shp=(s["f_g"] + 30) / (s["f_sh"] + 100),
        pace=(s["f_sh"] + s["a_sh"] + 82 * 3) / (ns + 3),
        clr=(s["f_clg"] + 40) / (s["f_clt"] + 46),
        to=(s["f_to"] + 13 * 3) / (ns + 3),
    )


for g in games:
    for side, team in (("h", g["home"]), ("a", g["away"])):
        s = sums.setdefault((team, g["season"]), blank())
        g[f"{side}_r"] = rates(s)
    if g["hs"] is None or g["as_"] is None or g["state"] != "final":
        continue
    for side, team, gf, ga, mine, theirs in (
        ("h", g["home"], g["hs"], g["as_"], 1, 0),
        ("a", g["away"], g["as_"], g["hs"], 0, 1),
    ):
        s = sums[(team, g["season"])]
        s["n"] += 1
        s["gf"] += gf
        s["ga"] += ga
        if g["stats"]:
            s["ns"] += 1
            for k in KEYS:
                s[f"f_{k}"] += g["stats"][mine][k]
                s[f"a_{k}"] += g["stats"][theirs][k]

FEATS = ["s_shp", "s_pace", "temp", "total", "s_gf", "s_clr", "s_fo", "s_to", "d_to"]


def feats(g, temp_default):
    h, a = g["h_r"], g["a_r"]
    temp = 68.0 if g["indoor"] else (g["temp"] if g["temp"] is not None else temp_default)
    return [
        h["shp"] + a["shp"],
        h["pace"] + a["pace"],
        temp,
        g["total"],
        h["gf"] + a["gf"],
        h["clr"] + a["clr"],
        h["fo"] + a["fo"],
        h["to"] + a["to"],
        h["to"] - a["to"],
    ]


def minn(g):
    return min(g["h_r"]["ns"], g["a_r"]["ns"])


lined = [g for g in games if g["total"] is not None and g["spread"] is not None]
temps = [g["temp"] for g in lined if g["temp"] is not None and not g["indoor"]]
TEMP_DEFAULT = float(np.median(temps)) if temps else 55.0
train = [
    g
    for g in lined
    if g["state"] == "final" and g["season"] >= FIRST_LINES and minn(g) >= 4 and g["hs"] is not None
]


def fit(rows):
    X = np.array([feats(g, TEMP_DEFAULT) for g in rows], float)
    y = np.array([g["hs"] + g["as_"] - g["total"] for g in rows], float)
    mu, sd = X.mean(0), X.std(0) + 1e-9
    Z = (X - mu) / sd
    b = np.linalg.solve(Z.T @ Z + LAMBDA * np.eye(Z.shape[1]), Z.T @ (y - y.mean()))
    return dict(mu=mu, sd=sd, b=b, c=float(y.mean()))


def predict(m, g):
    x = (np.array(feats(g, TEMP_DEFAULT), float) - m["mu"]) / m["sd"]
    return float(x @ m["b"] + m["c"])


full = fit(train)
# a finished season is graded with a model that learned only from the seasons before it, as it would have been live
# (until Dec 31, 2026 it left out just the season being graded). The first season has nothing to learn from.
prior = {y: fit([g for g in train if g["season"] < y]) for y in sorted({g["season"] for g in train})[1:]}

# ---------- sides model: every game's winner and spread pick, like the NFL model ----------
# Ridge on the home team's result against the spread (margin + spread) from the gap between the two
# teams' season-to-date rates; predicted home margin = −spread + that. Graded like the totals: earlier seasons only.
SIDE_FEATS = ["spread", "d_gf", "d_ga", "d_shp", "d_sv", "d_fo", "d_to", "d_clr"]
SIDE_LAMBDA = 200.0


def side_feats(g):
    h, a = g["h_r"], g["a_r"]
    return [
        g["spread"],
        h["gf"] - a["gf"],
        h["ga"] - a["ga"],
        h["shp"] - a["shp"],
        h["sv"] - a["sv"],
        h["fo"] - a["fo"],
        h["to"] - a["to"],
        h["clr"] - a["clr"],
    ]


def side_fit(rows):
    X = np.array([side_feats(g) for g in rows], float)
    y = np.array([g["hs"] - g["as_"] + g["spread"] for g in rows], float)
    mu, sd = X.mean(0), X.std(0) + 1e-9
    Z = (X - mu) / sd
    b = np.linalg.solve(Z.T @ Z + SIDE_LAMBDA * np.eye(Z.shape[1]), Z.T @ (y - y.mean()))
    return dict(mu=mu, sd=sd, b=b, c=float(y.mean()))


def side_predict(m, g):
    x = (np.array(side_feats(g), float) - m["mu"]) / m["sd"]
    return float(x @ m["b"] + m["c"])


side_full = side_fit(train)
side_prior = {y: side_fit([g for g in train if g["season"] < y]) for y in sorted({g["season"] for g in train})[1:]}


def pay(price):
    if price is None or abs(price) < 100 or abs(price) > 300:
        price = -115
    return 100 / abs(price) if price < 0 else price / 100


def settle(x):
    return None if x is None else (1 if x > 0 else 0 if x < 0 else 0.5)


out_games = {}
full_rec = {}  # every-game picks: kind → season → [wins, losses, pushes]
record = {}
original = {}
for g in lined:
    m = prior.get(g["season"]) if g["state"] == "final" else full
    if minn(g) >= 4 and m:
        pt = g["total"] + predict(m, g)
    else:
        pt = None
    edge = None if pt is None else pt - g["total"]
    done = g["state"] == "final" and g["hs"] is not None
    tot = (g["hs"] + g["as_"] - g["total"]) if done else None
    mar = (g["hs"] - g["as_"] + g["spread"]) if done else None
    ph, pa, po, pu = (g["price"] + [None] * 4)[:4]
    # the original rules (Dec 19): kept and graded as documented, shown as history only
    orig = []
    under = lambda: settle(None if tot is None else -tot)  # noqa: E731
    cold = not g["indoor"] and g["temp"] is not None and g["temp"] < COLD_F
    h, a = g["h_r"], g["a_r"]
    shooting = minn(g) >= 4 and h["shp"] + a["shp"] >= SHOOTING
    if cold:
        orig.append(["cold", "under", g["total"], pu, under()])
    if shooting:
        orig.append(["shooting", "under", g["total"], pu, under()])
    luck = None
    if minn(g) >= 4 and g["spread"] != 0:
        dog_home = g["spread"] > 0
        pdo_h, pdo_a = h["shp"] + h["sv"], a["shp"] + a["sv"]
        gap = (pdo_a - pdo_h) if dog_home else (pdo_h - pdo_a)
        if gap >= LUCK:
            side = "home" if dog_home else "away"
            line = g["spread"] if dog_home else -g["spread"]
            res = None if mar is None else (mar if dog_home else -mar)
            luck = [side, line, ph if dog_home else pa, settle(res)]
            orig.append(["luck", *luck])
    model_side = None
    if edge is not None and abs(edge) >= EDGE:
        over = edge > 0
        model_side = "over" if over else "under"
        orig.append(["model", model_side, g["total"], po if over else pu, settle(None if tot is None else (tot if over else -tot))])

    # the model's picks (refined Dec 20): one total and one side per game, in tiers
    # Tiers by how many seasons 2023-2026 the pick made money (owner, Dec 20):
    #   ★★ positive all 4 seasons: stacked under (2+ of cold, hot shooting, model leaning under 1+),
    #                              altitude over (not cold, no stack), every home underdog
    #   ★  positive 3 of 4:        model 1.5+ goals off the total with no stack
    #   lean 2 or fewer:           a lone under signal or a 1-1.5 model edge, the unlucky road dog
    picks = []
    signals = int(cold) + int(shooting) + int(model_side == "under")
    over_res = settle(None if tot is None else tot)
    if signals >= 2:
        picks.append(["stack", "under", g["total"], pu, under(), "★★"])
    elif g["altitude"] and not cold:
        picks.append(["altitude", "over", g["total"], po, over_res, "★★"])
    elif edge is not None and abs(edge) >= STAR_EDGE:
        over = edge > 0
        picks.append(["model", "over" if over else "under", g["total"], po if over else pu,
                      settle(None if tot is None else (tot if over else -tot)), "★"])
    elif signals == 1 or model_side:
        side = model_side or "under"
        picks.append(["lean-total", side, g["total"], po if side == "over" else pu,
                      settle(None if tot is None else (tot if side == "over" else -tot)), "lean"])
    if g["spread"] > 0:  # every home underdog (owner, Dec 20)
        picks.append(["home-dog", "home", g["spread"], ph, settle(mar), "★★"])
    elif luck and luck[0] == "away":
        picks.append(["road-dog", *luck, "lean"])

    # every-game picks (like the NFL model): winner, side against the spread, over/under
    every = None
    if pt is not None:
        sm = side_prior[g["season"]] if g["state"] == "final" else side_full
        ats = side_predict(sm, g)  # home result vs the spread
        pm = -g["spread"] + ats  # predicted home margin
        win_home = pm > 0 if pm != 0 else g["spread"] <= 0
        su = None if not done else (None if g["hs"] == g["as_"] else int((g["hs"] > g["as_"]) == win_home))
        ats_home = ats >= 0
        over = edge > 0
        # a best bet on the game wins over the every-game lean, so the two never disagree
        for p in picks:
            if p[1] in ("home", "away"):
                ats_home = p[1] == "home"
            elif p[1] in ("over", "under"):
                over = p[1] == "over"
        atsr = settle(None if mar is None else (mar if ats_home else -mar))
        our = settle(None if tot is None else (tot if over else -tot))
        every = [round(pm, 2), "home" if win_home else "away", su, "home" if ats_home else "away", atsr,
                 "over" if over else "under", our]
        for key, res in (("winner", su), ("ats", atsr), ("ou", our)):
            if res is None:
                continue
            r = full_rec.setdefault(key, {}).setdefault(str(g["season"]), [0, 0, 0])
            r[0 if res == 1 else 1 if res == 0 else 2] += 1

    out_games[g["id"]] = [None if pt is None else round(pt, 2), None if edge is None else round(edge, 2), picks, every]
    for book, plist in ((record, picks), (original, orig)):
        for rule, _side, _line, price, res, *_ in plist:
            if res is None:
                continue
            r = book.setdefault(rule, {}).setdefault(str(g["season"]), [0, 0, 0, 0.0])
            if res == 1:
                r[0] += 1
                r[3] += pay(price)
            elif res == 0:
                r[1] += 1
                r[3] -= 1
            else:
                r[2] += 1
for book in (record, original):
    for rule in book.values():
        for v in rule.values():
            v[3] = round(v[3], 2)

latest = max(years)
teams = {
    team: {k: round(v, 4) for k, v in rates(s).items()}
    for (team, season), s in sums.items()
    if season == latest
}

model = dict(
    features=FEATS,
    mean=[round(float(v), 4) for v in full["mu"]],
    sd=[round(float(v), 4) for v in full["sd"]],
    weights=[round(float(v), 4) for v in full["b"]],
    intercept=round(full["c"], 4),
    tempDefault=TEMP_DEFAULT,
    trainedOn=len(train),
    sides=dict(
        features=SIDE_FEATS,
        mean=[round(float(v), 4) for v in side_full["mu"]],
        sd=[round(float(v), 4) for v in side_full["sd"]],
        weights=[round(float(v), 4) for v in side_full["b"]],
        intercept=round(side_full["c"], 4),
    ),
    rules=dict(coldF=COLD_F, shooting=SHOOTING, luck=LUCK, edge=EDGE, starEdge=STAR_EDGE),
)
os.makedirs(os.path.dirname(OUT) or ".", exist_ok=True)
with open(OUT, "w") as f:
    json.dump(
        dict(
            updated=datetime.now(timezone.utc).isoformat(timespec="seconds"),
            season=latest,
            model=model,
            games=out_games,
            teams=teams,
            record=record,
            original=original,
            every=full_rec,
            indoor=sorted({g["venue"] for g in games if g["indoor"] and g["venue"]}),
        ),
        f,
        separators=(",", ":"),
    )
print(f"model: trained on {len(train)} games; {len(out_games)} lined games; temp default {TEMP_DEFAULT:.0f}F")
for key, seasons in full_rec.items():
    w = sum(v[0] for v in seasons.values())
    l = sum(v[1] for v in seasons.values())
    by = " | ".join(f"{y} {v[0]}-{v[1]}" for y, v in sorted(seasons.items()))
    print(f"every game {key:7s} {w}-{l} ({100 * w / max(w + l, 1):.1f}%)  {by}")
for title, book in (("model picks", record), ("original rules", original)):
    print(title)
    for rule, seasons in sorted(book.items()):
        w = sum(v[0] for v in seasons.values())
        l = sum(v[1] for v in seasons.values())
        u = sum(v[3] for v in seasons.values())
        by = " | ".join(f"{y} {v[0]}-{v[1]} {v[3]:+.1f}" for y, v in sorted(seasons.items()))
        print(f"  {rule:10s} {w}-{l} {u:+.1f}u ({100 * u / max(w + l, 1):+.1f}%)  {by}")
