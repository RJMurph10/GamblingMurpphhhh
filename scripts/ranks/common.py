"""Player grades: the parts every sport shares.

A grade says how good a player's season was next to the other regulars at his position. For each stat that matters at the position:
  1. pull it toward the position's average when the sample is small (`k` = how much average play is mixed in),
  2. turn it into "how far from the average regular" (standard deviations, extreme values capped at 3.5),
  3. add the stats up with the position's weights.
The total becomes a 40 to 99 grade: 72 is the average regular, about 82 one step above, 89 two, 94 three."""
import datetime, json, os, urllib.request
import numpy as np, pandas as pd

CACHE = os.environ.get("RANKS_CACHE", "/tmp/ranks-cache")

def fetch(url, name, fresh=False):
    """Download once; `fresh` re-reads this season's file."""
    os.makedirs(CACHE, exist_ok=True); p = f"{CACHE}/{name}"
    if fresh or not os.path.exists(p) or not os.path.getsize(p):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=180) as r: b = r.read()
            open(p, "wb").write(b)
        except Exception as e:
            if os.path.exists(p) and os.path.getsize(p): return p
            print("no file", url, e); return None
    return p

num = lambda s: pd.to_numeric(s, errors="coerce")

def shrink(rate, n, k, ref):
    """A rate pulled toward the regulars' weighted average by k units of average play."""
    ok = ref & rate.notna() & (n > 0)
    m = np.average(rate[ok], weights=n[ok]) if ok.any() else 0.0
    return (rate.fillna(m) * n + m * k) / (n + k)

def z(x, ref, cap=3.5):
    v = x[ref]; s = v.std(ddof=0)
    return ((x - v.mean()) / s).clip(-cap, cap).fillna(0) if s and s == s else x * 0.0

def to_grade(t, spread=27, scale=2.6): return 72 + spread * np.tanh(t / scale)

def grade(d, ref, parts, spread=27):
    """parts: [(weight, values)], values already shrunk. ref = the regulars everyone is compared with."""
    c = sum(w * z(v, ref) for w, v in parts)
    s = z(c, ref) if ref.sum() >= 8 else c / max(sum(abs(w) for w, _ in parts), 1e-9)
    return to_grade(s, spread)

def out(league, season, label, positions, cols, rows, note):
    """rows: dicts with id, n(ame), t(eam), p(osition), g(rade) or None, gp, v (stat strings in the position's column order)."""
    rows = sorted(rows, key=lambda r: (-(r["g"] if r["g"] is not None else -1), -(r.get("o") or 0), r["n"]))
    fix = CODES.get(league, {}); nm = NAMES.get(league)
    for r in rows: r["t"] = fix.get(r["t"], r["t"])
    x = {"teams": {t: nm[t] for t in sorted({r["t"] for r in rows if r["t"] == r["t"]}) if t in nm}} if nm else {}
    return dict(**x, league=league, season=season, label=label, updated=datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), positions=positions, cols=cols, note=note,
                players=[[r["id"], r["n"], r["t"], r["p"], None if r["g"] is None else round(float(r["g"]), 1), int(r["gp"]), r["v"]] for r in rows])

def f1(x): return "—" if x is None or x != x else f"{x:.1f}"
def f0(x): return "—" if x is None or x != x else f"{x:.0f}"
def pct(x): return "—" if x is None or x != x else f"{100 * x:.1f}%"
def sgn(x, n=1): return "—" if x is None or x != x else f"{x:+.{n}f}"

# the site's team codes (ESPN's), and names so a search for "Lakers" works
CODES = {"nfl": {"LA": "LAR", "WAS": "WSH"}, "nhl": {"TBL": "TB", "NJD": "NJ", "LAK": "LA", "SJS": "SJ", "UTA": "UTAH"}}
def _n(s): return dict(x.split(":") for x in s.split(","))
NAMES = {
    "nfl": _n("ARI:Arizona Cardinals,ATL:Atlanta Falcons,BAL:Baltimore Ravens,BUF:Buffalo Bills,CAR:Carolina Panthers,CHI:Chicago Bears,CIN:Cincinnati Bengals,CLE:Cleveland Browns,DAL:Dallas Cowboys,DEN:Denver Broncos,DET:Detroit Lions,GB:Green Bay Packers,HOU:Houston Texans,IND:Indianapolis Colts,JAX:Jacksonville Jaguars,KC:Kansas City Chiefs,LAR:Los Angeles Rams,LAC:Los Angeles Chargers,LV:Las Vegas Raiders,OAK:Oakland Raiders,MIA:Miami Dolphins,MIN:Minnesota Vikings,NE:New England Patriots,NO:New Orleans Saints,NYG:New York Giants,NYJ:New York Jets,PHI:Philadelphia Eagles,PIT:Pittsburgh Steelers,SEA:Seattle Seahawks,SF:San Francisco 49ers,TB:Tampa Bay Buccaneers,TEN:Tennessee Titans,WSH:Washington Commanders"),
    "nhl": _n("ANA:Anaheim Ducks,ARI:Arizona Coyotes,BOS:Boston Bruins,BUF:Buffalo Sabres,CAR:Carolina Hurricanes,CBJ:Columbus Blue Jackets,CGY:Calgary Flames,CHI:Chicago Blackhawks,COL:Colorado Avalanche,DAL:Dallas Stars,DET:Detroit Red Wings,EDM:Edmonton Oilers,FLA:Florida Panthers,LA:Los Angeles Kings,MIN:Minnesota Wild,MTL:Montreal Canadiens,NJ:New Jersey Devils,NSH:Nashville Predators,NYI:New York Islanders,NYR:New York Rangers,OTT:Ottawa Senators,PHI:Philadelphia Flyers,PIT:Pittsburgh Penguins,SEA:Seattle Kraken,SJ:San Jose Sharks,STL:St. Louis Blues,TB:Tampa Bay Lightning,TOR:Toronto Maple Leafs,UTAH:Utah Mammoth,VAN:Vancouver Canucks,VGK:Vegas Golden Knights,WPG:Winnipeg Jets,WSH:Washington Capitals"),
    "mlb": _n("ARI:Arizona Diamondbacks,ATL:Atlanta Braves,ATH:Athletics,OAK:Oakland Athletics,BAL:Baltimore Orioles,BOS:Boston Red Sox,CHC:Chicago Cubs,CHW:Chicago White Sox,CIN:Cincinnati Reds,CLE:Cleveland Guardians,COL:Colorado Rockies,DET:Detroit Tigers,HOU:Houston Astros,KC:Kansas City Royals,LAA:Los Angeles Angels,LAD:Los Angeles Dodgers,MIA:Miami Marlins,MIL:Milwaukee Brewers,MIN:Minnesota Twins,NYM:New York Mets,NYY:New York Yankees,PHI:Philadelphia Phillies,PIT:Pittsburgh Pirates,SD:San Diego Padres,SEA:Seattle Mariners,SF:San Francisco Giants,STL:St. Louis Cardinals,TB:Tampa Bay Rays,TEX:Texas Rangers,TOR:Toronto Blue Jays,WSH:Washington Nationals"),
}
