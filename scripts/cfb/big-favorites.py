"""College football favorites of 35 or more: the 1st-half spread, and the favorite's own points over his team total.

  python3 scripts/cfb/big-favorites.py --site SITE [--saved DIR]

Reads Action Network's scoreboard (DraftKings' lines, quarter scores) and writes SITE/cfb/big-favorites.json. A pick is
saved at the first DraftKings line and price we see once the full-game spread is 35+, and never changes. --saved rebuilds
past seasons from downloaded weeks (DIR/<year>-*.json.gz), marked as backtest.

Backtest at DraftKings, 1 unit: 1st-half spread 122-70 (+38.8u: 2024 +20%, 2025 +14%, 2026 +26%), team total over 101-64
(+23.2u: +23%, +2%, +18%). Why a ★ at most: 2022 and 2023 have no saved lines, and with estimated ones 2023 lost a little; and
favorites of 35+ covered less than half the time from 2013 to 2020, so this is a recent thing. Both bets are often on the
same game and win together (correlation 0.45).
"""
import argparse, datetime, glob, gzip, json, os, urllib.request

MIN = 35
DK = "68"
URL = "https://api.actionnetwork.com/web/v2/scoreboard/ncaaf?bookIds=68&season={}&seasonType={}&week={}&division=FBS&periods=event,firsthalf"
TEAM_TOTAL = "core_bet_type_6_team_score"
KINDS = ("half", "team")
decimal = lambda p: 1 + (p / 100 if p > 0 else 100 / -p)


def weeks(now):
    """The weeks a day can touch: Action's week 1 ends on Labor Day."""
    first = datetime.date(now.year, 9, 1)
    labor = first + datetime.timedelta(days=(7 - first.weekday()) % 7)
    n = (now - labor).days
    w = 1 if n <= 0 else 2 + (n - 1) // 7
    return [x for x in (w - 1, w, w + 1) if 1 <= x <= 16]


def fetch(season, week):
    req = urllib.request.Request(URL.format(season, "reg", week), headers={"User-Agent": "Mozilla/5.0"})
    return [slim(g) for g in json.load(urllib.request.urlopen(req, timeout=40)).get("games") or []]


def slim(g):
    box = g.get("boxscore") or {}
    markets = (g.get("markets") or {}).get(DK) or {}
    return dict(
        id=g["id"], st=g.get("status"), t=g.get("start_time"), season=g.get("season"), aw=g.get("away_team_id"), hm=g.get("home_team_id"),
        teams=[(t["id"], t["abbr"], t["full_name"]) for t in g["teams"]],
        ls=[(x.get("away_points"), x.get("home_points")) for x in box.get("linescore") or []],
        fin=[box.get("total_away_points"), box.get("total_home_points")],
        m={DK: {p: {k: [(x["side"], x["value"], x["odds"], x.get("team_id")) for x in v if not x.get("is_live")] for k, v in mm.items()} for p, mm in markets.items()}},
    )


def price(rows, side, team=None):
    return next(((v, o) for s, v, o, t in rows or [] if s == side and v is not None and o and 100 <= abs(o) <= 250 and (team is None or t == team)), None)


def bets(g):
    """The two bets on a game, or none: (kind, favorite's name, opponent, line, price, full-game spread, favorite at home)."""
    m = g["m"].get(DK, {})
    full = m.get("event", {})
    spread = price(full.get("spread"), "home")
    if not spread or abs(spread[0]) < MIN:
        return []
    home = spread[0] < 0
    names = {t[0]: t[2] for t in g["teams"]}
    fav, dog = (g["hm"], g["aw"]) if home else (g["aw"], g["hm"])
    out = []
    half = price(m.get("firsthalf", {}).get("spread"), "home" if home else "away")
    team = price(full.get(TEAM_TOTAL), "over", fav)
    for kind, x in (("half", half), ("team", team)):
        if x:
            out.append((kind, names.get(fav, ""), names.get(dog, ""), float(x[0]), int(x[1]), -abs(float(spread[0])), home))
    return out


def grade(p, g):
    """Fills in the result once the game is final and its quarters add up."""
    ls = [(a or 0, b or 0) for a, b in g["ls"]]
    if g["st"] != "complete" or g["fin"][0] is None or len(ls) < 2:
        return
    if (sum(a for a, _ in ls), sum(b for _, b in ls)) != tuple(g["fin"]):
        return
    i = 1 if p["atHome"] else 0
    if p["kind"] == "half":
        mine, theirs = sum(q[i] for q in ls[:2]), sum(q[1 - i] for q in ls[:2])
        p["score"], d = [mine, theirs], mine - theirs + p["line"]
    else:
        p["score"], d = [g["fin"][i]], g["fin"][i] - p["line"]
    p["result"] = "push" if d == 0 else "win" if d > 0 else "loss"
    p["units"] = 0 if d == 0 else round(decimal(p["price"]) - 1, 3) if d > 0 else -1


def add(picks, games, now, backtest=False):
    have = {(p["game"], p["kind"]) for p in picks}
    for g in games:
        for p in picks:
            if p["game"] == g["id"] and not p.get("result"):
                grade(p, g)
        if not backtest and (g["st"] == "complete" or g["t"] <= now):
            continue
        for kind, fav, dog, line, px, spread, home in bets(g):
            if (g["id"], kind) in have:
                continue
            p = dict(game=g["id"], season=g["season"], date=g["t"], kind=kind, team=fav, opponent=dog, atHome=home, spread=spread, line=line, price=px)
            if backtest:
                p["backtest"] = True
                grade(p, g)
                if not p.get("result"):
                    continue
            else:
                p["at"] = now
            picks.append(p)


def record(picks):
    out = {}
    for p in picks:
        if p.get("result") in ("win", "loss", "push"):
            r = out.setdefault(p["kind"], {}).setdefault(str(p["season"]), [0, 0, 0, 0.0])
            r[("win", "loss", "push").index(p["result"])] += 1
            r[3] = round(r[3] + p["units"], 3)
    return out


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--site", required=True)
    a.add_argument("--saved")
    a = a.parse_args()
    now = datetime.datetime.now(datetime.timezone.utc)
    stamp = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    path = f"{a.site}/cfb/big-favorites.json"
    picks = json.load(open(path))["picks"] if os.path.exists(path) else []
    if a.saved:
        seen = set()
        for f in sorted(glob.glob(f"{a.saved}/*.json.gz")):
            games = [g for g in json.load(gzip.open(f)) if g["id"] not in seen]
            seen |= {g["id"] for g in games}
            add(picks, games, stamp, backtest=True)
    elif 8 <= now.month <= 12:
        for w in weeks(now.date()):
            add(picks, fetch(now.year, w), stamp)
    picks.sort(key=lambda p: (p["date"], p["game"], p["kind"]))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    json.dump(dict(updated=stamp, record=record(picks), picks=picks), open(path, "w"), separators=(",", ":"))
    for k, r in record(picks).items():
        print(k, {y: f"{v[0]}-{v[1]} {v[3]:+.1f}u" for y, v in r.items()})


if __name__ == "__main__":
    main()
