"""NFL player projections from everything known before kickoff (project doc sharper-prop-projections-jan-2-2027).

Learned from every NFL game since 2014: his role (snaps, share of throws and carries), which teammates are out and the
share they leave behind, how good he is per chance, the passer, what the defense allows, the spread and total, wind and
rest. His chances are projected first, then the stat. Boosted trees are fit on earlier seasons only.

  python project.py --site props-site --data line-history/data --cache nflverse-cache
  out  <site>/nfl/projections.json      this week's projections with a 70% range, and the same model on earlier weeks
       <site>/nfl/projection-log-<season>.json  our number, the line and the result for every prop, and the score by week

Passing yards and passing touchdowns are logged but not shown: they didn't beat the site's own number. No odds requests."""
import argparse, glob, json, os, re, time, urllib.request, warnings
from datetime import datetime, timedelta, timezone
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as Trees

warnings.filterwarnings("ignore")
REL = "https://github.com/nflverse/nflverse-data/releases/download"
FILES = {"stats": "stats_player/stats_player_week_{y}.parquet", "snaps": "snap_counts/snap_counts_{y}.parquet", "injuries": "injuries/injuries_{y}.parquet"}
GAMES = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"
FIRST = 2014
V = ['completions','attempts','passing_yards','passing_tds','passing_interceptions','passing_epa','sacks_suffered','passing_air_yards','carries','rushing_yards','targets','receptions','receiving_yards','receiving_air_yards','receiving_first_downs']
OUT = {"Out", "Doubtful", "Injured Reserve", "Suspension", "Physically Unable to Perform", "Non-Football Injury"}
ESPN = {"LA": "LAR", "WAS": "WSH"}


def get(url, path, fresh=False):
    if fresh or not os.path.exists(path):
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        for n in range(5):
            try:
                urllib.request.urlretrieve(url, path + ".tmp"); os.replace(path + ".tmp", path); break
            except Exception as e:
                if n < 4: time.sleep(3 * (n + 1)); continue
                if not os.path.exists(path): raise
                print("kept the last", path, e)
    return path


def load(cache, season):
    f = lambda k, y: pd.read_parquet(get(f"{REL}/{FILES[k].format(y=y)}", f"{cache}/{k}_{y}.parquet", y == season))
    Y = range(FIRST, season + 1)
    W = pd.concat([f('stats', y)[['player_id','player_display_name','position','season','week','team'] + V] for y in Y], ignore_index=True).rename(columns={'player_id': 'gsis_id', 'position': 'wpos'})
    S = pd.concat([f('snaps', y)[['game_id','pfr_player_id','position','team','offense_pct','defense_pct']] for y in Y], ignore_index=True)
    P = pd.read_parquet(get(f"{REL}/players/players.parquet", f"{cache}/players.parquet", True))[['gsis_id','pfr_id','espn_id','display_name']]
    S = S.merge(P[['gsis_id','pfr_id']].dropna().drop_duplicates('pfr_id'), left_on='pfr_player_id', right_on='pfr_id'); S['next'] = False
    I = pd.concat([f('injuries', y)[['season','week','team','gsis_id','report_status']] for y in Y], ignore_index=True).drop_duplicates(['season','week','gsis_id'], keep='last')
    G = pd.read_csv(get(GAMES, f"{cache}/games.csv", True), low_memory=False)
    return W, S, P, I, G[G.season.isin(Y)]


def table(W, S, I, G):
    """One row per player per game, every column known before kickoff. Returns the rows and the column groups."""
    c=['game_id','season','week','total_line','temp','wind','roof','surface']
    T=pd.concat([G.assign(team=G.home_team,opp=G.away_team,sp=G.spread_line,hm=1,rest=G.home_rest,qb=G.home_qb_id),G.assign(team=G.away_team,opp=G.home_team,sp=-G.spread_line,hm=0,rest=G.away_rest,qb=G.away_qb_id)])[c+['team','opp','sp','hm','rest','qb']]
    T['imp']=T.total_line/2+T.sp/2;ind=T.roof.isin(['dome','closed']);T['wd']=np.where(ind,0,T.wind);T['tp']=np.where(ind,70,T.temp);T['ind']=ind*1
    T=T.sort_values(['team','season','week']).reset_index(drop=True)
    tm=W.groupby(['season','week','team'])[V].sum().add_prefix('T_').reset_index();T=T.merge(tm,on=['season','week','team'],how='left')
    T['T_pr']=T.T_attempts/(T.T_attempts+T.T_carries);T['T_plays']=T.T_attempts+T.T_carries+T.T_sacks_suffered;T['T_ypa']=T.T_passing_yards/T.T_attempts.clip(1)
    ew=lambda g,h:g.transform(lambda x:x.shift(1).ewm(halflife=h).mean())
    tf=[]
    for k in('T_attempts','T_carries','T_pr','T_plays','T_passing_yards','T_ypa','T_passing_epa','T_sacks_suffered'):T['t'+k[1:]]=ew(T.groupby('team')[k],5);tf.append('t'+k[1:])
    # what the defence allowed
    pg=W.assign(pg=W.wpos.map({'WR':'WR','TE':'TE','RB':'RB','FB':'RB'}));pv=pg.dropna(subset=['pg']).pivot_table(index=['season','week','team'],columns='pg',values=['targets','receptions','receiving_yards'],aggfunc='sum');pv.columns=[f'A_{b}_{a}' for a,b in pv.columns];AP=list(pv.columns)
    A=T.merge(pv.reset_index(),on=['season','week','team'],how='left')[['season','week','opp','T_attempts','T_completions','T_passing_yards','T_ypa','T_passing_epa','T_carries','T_rushing_yards','T_plays','T_pr','T_sacks_suffered']+AP].rename(columns={'opp':'team'}).sort_values(['team','season','week'])
    df=[]
    for k in [c for c in A if c[:2] in('T_','A_')]:A['d'+k]=ew(A.groupby('team')[k],7);df.append('d'+k)
    T=T.merge(A[['season','week','team']+df].rename(columns={'team':'opp'}),on=['season','week','opp'],how='left')
    # player rows
    O=S[(S.offense_pct>0)|S.next][['game_id','gsis_id','team','offense_pct','position','next']]
    d=O.merge(T,on=['game_id','team']).merge(W.drop(columns='wpos'),on=['gsis_id','season','week','team'],how='left')
    d=d[d.position.isin(['QB','RB','FB','HB','WR','TE'])];d['position']=d.position.replace({'FB':'RB','HB':'RB'});d[V]=d[V].fillna(0.)
    d['nm']=d.groupby('gsis_id').player_display_name.transform(lambda x:x.ffill().bfill());d=d.sort_values(['season','week']).reset_index(drop=True)
    d['tsh']=d.targets/d.T_targets.clip(1);d['csh']=d.carries/d.T_carries.clip(1);d['ash']=d.receiving_air_yards/d.T_receiving_air_yards.clip(1);d['ptp']=d.attempts/d.T_attempts.clip(1)
    g=d.groupby('gsis_id');pf=[]
    for k,hs in dict(offense_pct=(2,6),tsh=(3,10),csh=(3,10),ash=(6,),targets=(3,10),receptions=(3,10),receiving_yards=(3,10),carries=(3,10),rushing_yards=(4,10),attempts=(3,10),completions=(5,),passing_yards=(3,10),receiving_first_downs=(8,),passing_epa=(8,),sacks_suffered=(8,)).items():
        for h in hs:d[f'{k}_{h}']=ew(g[k],h);pf.append(f'{k}_{h}')
    cs=lambda k:g[k].cumsum()-d[k]
    pm={'WR':(.62,8.),'TE':(.67,7.4),'RB':(.76,5.9),'QB':(.7,6.)};a=d.position.map(lambda p:pm[p][0]);b=d.position.map(lambda p:pm[p][1])
    d['cr']=(cs('receptions')+a*40)/(cs('targets')+40);d['ypt']=(cs('receiving_yards')+b*60)/(cs('targets')+60);d['adot']=(cs('receiving_air_yards')+8*30*(d.position!='RB'))/(cs('targets')+30)
    d['ypc']=(cs('rushing_yards')+4.3*60)/(cs('carries')+60);d['ypa']=(cs('passing_yards')+7*150)/(cs('attempts')+150);d['cmp']=(cs('completions')+.63*150)/(cs('attempts')+150);d['n']=g.cumcount();d['lsn']=g.offense_pct.shift(1);d['lts']=g.tsh.shift(1);d['lcs']=g.csh.shift(1)
    pf+=['cr','ypt','adot','ypc','ypa','cmp','n','lsn','lts','lcs']
    # today's passer, as he was coming in
    q=d[d.position=='QB'][['game_id','gsis_id','ypa','cmp','attempts_10','passing_epa_8','n']].rename(columns={'gsis_id':'qb','ypa':'q_ypa','cmp':'q_cmp','attempts_10':'q_att','passing_epa_8':'q_epa','n':'q_n'});d=d.merge(q,on=['game_id','qb'],how='left')
    d['newqb']=(d.qb!=d.groupby(['gsis_id']).qb.shift(1))*1
    # who's out: usual share over the team's last 4 games this season
    st=I[I.report_status.isin(['Out','Doubtful'])];bad=set(zip(st.season,st.week,st.gsis_id));rep=set(zip(I.season,I.week,I.gsis_id))
    L=S.merge(T[['game_id','team','season','week']],on=['game_id','team']).merge(W[['gsis_id','season','week','team','carries','targets']],on=['gsis_id','season','week','team'],how='left').merge(tm[['season','week','team','T_carries','T_targets']],on=['season','week','team'],how='left')
    L['cs']=(L.carries/L.T_carries.clip(1)).fillna(0);L['ts']=(L.targets/L.T_targets.clip(1)).fillna(0);L['pg']=L.position.replace({'FB':'RB','HB':'RB','G':'OL','T':'OL','C':'OL','OT':'OL','OG':'OL','CB':'DB','S':'DB','SS':'DB','FS':'DB','DB':'DB','DE':'DL','DT':'DL','NT':'DL','LB':'LB','OLB':'LB','ILB':'LB','MLB':'LB'})
    by={k:v for k,v in L.groupby(['team','season'])};R=[];TM=[]
    for (t,s),z in T.groupby(['team','season']):
        Q=by.get((t,s))
        if Q is None:continue
        wk=z.week.tolist();wq={w:v for w,v in Q.groupby('week')}
        for i,(w,gid) in enumerate(zip(z.week,z.game_id)):
            cur=wq.get(w);played=set(cur.gsis_id) if cur is not None else set();r=[wq[x] for x in wk[max(0,i-4):i] if x in wq]
            if not r:TM.append((gid,t,0,0,0,0,0,0,0,0));[R.append((gid,p,0,0,0,0,0,0)) for p in played];continue
            last=set(r[-1].gsis_id);u=pd.concat(r).groupby('gsis_id').agg(cs=('cs','mean'),ts=('ts','mean'),sn=('offense_pct','mean'),ds=('defense_pct','mean'),pg=('pg','first'))
            gone=np.array([(s,w,p) in bad or (p not in last and (s,w,p) not in rep) for p in u.index])
            o=u[gone];sk=lambda p,c:o.loc[o.pg==p,c].sum()
            TM.append((gid,t,sk('WR','ts'),sk('TE','ts'),sk('RB','ts'),sk('RB','cs'),sk('OL','sn'),sk('DB','ds'),sk('DL','ds'),sk('LB','ds')))
            inn=u[~gone]
            for p in played:
                if p not in u.index:R.append((gid,p,0,0,0,0,0,0));continue
                pg_=u.pg[p];m=inn[(inn.pg==pg_)&(inn.index!=p)];R.append((gid,p,u.ts[p],u.cs[p],m.ts.sum(),m.ts.max() if len(m) else 0,m.cs.sum(),m.cs.max() if len(m) else 0))
    TM=pd.DataFrame(TM,columns='game_id team o_wr o_te o_rbt o_rbc o_ol o_db o_dl o_lb'.split());d=d.merge(TM,on=['game_id','team'],how='left').merge(TM.rename(columns={'team':'opp','o_db':'x_db','o_dl':'x_dl','o_lb':'x_lb'})[['game_id','opp','x_db','x_dl','x_lb']],on=['game_id','opp'],how='left')
    d=d.merge(pd.DataFrame(R,columns='game_id gsis_id uts ucs mts mtx mcs mcx'.split()).drop_duplicates(['game_id','gsis_id']),on=['game_id','gsis_id'],how='left')
    d['ov']=d.o_wr+d.o_te+d.o_rbt;d['nts']=d.uts/(1-d.ov.clip(0,.6));d['ncs']=d.ucs/(1-d.o_rbc.clip(0,.8));d['ntg']=d.nts*d.t_attempts;d['nca']=d.ncs*d.t_carries
    of=['o_wr','o_te','o_rbt','o_rbc','o_ol','x_db','x_dl','x_lb','ov'];rf=['uts','ucs','mts','mtx','mcs','mcx','nts','ncs','ntg','nca']
    qf=['q_ypa','q_cmp','q_att','q_epa','q_n','newqb'];gf=['sp','total_line','imp','hm','rest','week','wd','tp','ind']
    for p in('WR','TE','RB'):d['is'+p]=(d.position==p)*1
    return d, dict(pf=pf,tf=tf,df=df,of=of,rf=rf,qf=qf,gf=gf)


# market: (column, the chances it comes from, his rate per chance, who gets one)
CHANCES = {"rec": "targets", "run": "carries", "pass": "attempts"}
MARKETS = {  # name on the board -> (site key, kind, column, rate, shown on the site)
    "Receptions": ("receptions", "rec", "receptions", "cr", True), "Rec yds": ("rec_yds", "rec", "receiving_yards", "ypt", True),
    "Carries": ("rush_att", "run", "carries", None, True), "Rush yds": ("rush_yds", "run", "rushing_yards", "ypc", True),
    "Pass att": ("pass_att", "pass", "attempts", None, True), "Completions": ("pass_cmp", "pass", "completions", "cmp", True),
    "Pass yds": ("pass_yds", "pass", "passing_yards", "ypa", False), "Pass TDs": ("pass_tds", "pass", "passing_tds", None, False)}
BIG = dict(max_iter=300, learning_rate=.04, max_leaf_nodes=12, min_samples_leaf=60, l2_regularization=10, max_features=.5)
SMALL = dict(BIG, max_iter=140, max_leaf_nodes=6, min_samples_leaf=40)  # quarterbacks: one a team a game
LOW, HIGH, NEAR = .15, .85, .2  # the range 7 in 10 games land in, from players projected about the same


def columns(F):
    every = F['pf'] + F['rf'] + F['of'] + F['tf'] + F['df'] + F['gf'] + ['isWR', 'isTE', 'isRB']; team = F['tf'] + F['df']
    drop = lambda words, keep: [c for c in every if c in keep or not any(w in c for w in words)]
    return dict(
        rec=drop(('carries','rushing','attempts_','completions_','passing_yards_','ypc','csh','lcs','ypa','cmp','passing_epa_','sacks_suffered_'), team) + F['qf'],
        run=drop(('dA_','air','adot','first_downs'), ()),
        **{'pass': drop(('receiv','tsh','ash','targets_','receptions_','uts','ucs','mts','mcs','mtx','mcx','nts','ncs','ntg','nca','adot','cr','ypt','lts','is'), F['df'])})


def groups(d):
    """(kind, rows) pairs fit on their own: pass catchers, running backs, quarterbacks running, quarterbacks throwing."""
    start = d.position.eq('QB') & (d.qb == d.gsis_id) & (d.attempts.ge(1) | d.next)
    return [("rec", d.targets_3.ge(1.5) & d.position.ne('QB'), BIG), ("run", (d.carries_3.ge(3) | d.ncs.ge(.12)) & d.position.eq('RB'), BIG),
            ("run", start, SMALL), ("pass", start, SMALL)]


def trees(tr, te, X, y, kw, loss="absolute_error", seeds=4):
    return sum(Trees(**kw, loss=loss, random_state=s).fit(tr[X], tr[y]).predict(te[X]) for s in range(seeds)) / seeds


def chances(tr, te, X, role, kw):
    """His expected chances: for training rows, from models that never saw that season."""
    own = pd.Series(index=tr.index, dtype=float)
    for b in np.array_split(np.sort(tr.season.unique()), 4):
        h = tr.season.isin(b); own[h] = trees(tr[~h], tr[h], X, role, kw, "squared_error", 1)
    return own, trees(tr, te, X, role, kw, "squared_error", 2)


def both(tr, te, X, col, rate, kw, seeds=4):
    """Straight from the evidence, and from his expected chances; averaged."""
    X2 = X + ['er']
    if rate: tr, te, X2 = tr.assign(ex=tr.er * tr[rate]), te.assign(ex=te.er * te[rate]), X2 + ['ex']
    return ((trees(tr, te, X, col, kw, seeds=seeds) + trees(tr, te, X2, col, kw, seeds=seeds)) / 2).clip(0)


def project(d, F, season):
    """Every player game of `season`, projected by models fit on the seasons before it."""
    d = d[d.n > 0]; XS = columns(F); out = []
    for kind, who, kw in groups(d):
        q = d[who]; tr, te, X = q[(q.season < season) & ~q.next], q[q.season == season], XS[kind]
        if not len(te): continue
        a, b = chances(tr, te, X, CHANCES[kind], kw); tr, te = tr.assign(er=a), te.assign(er=b)
        for m, (key, k, col, rate, _) in MARKETS.items():
            if k != kind: continue
            p = both(tr, te, X, col, rate, kw); seen = pd.Series(index=tr.index, dtype=float)
            for fold in np.array_split(np.sort(tr.season.unique()), 4):
                h = tr.season.isin(fold); seen[h] = both(tr[~h], tr[h], X, col, rate, kw, 1)
            s, did, add = seen.values, tr[col].values, 1.0 if col in ("receptions", "carries", "passing_tds") else 5.0
            lo, hi = [], []
            for x in p:  # what players projected about the same went on to do, the closest counting most
                w = np.exp(-.5 * (np.log((s + add) / (x + add)) / NEAR) ** 2); near = w > .05
                z = did[near] * (x + add) / (s[near] + add); o = np.argsort(z); c = np.cumsum(w[near][o]) / w[near].sum()
                lo.append(z[o][min(len(o) - 1, np.searchsorted(c, LOW))]); hi.append(z[o][min(len(o) - 1, np.searchsorted(c, HIGH))])
            out.append(te[['game_id','gsis_id','season','week','team','opp','nm','position','next']].assign(m=m, p=p, lo=np.round(lo).clip(0), hi=np.round(hi), act=te[col]))
    return pd.concat(out, ignore_index=True)


norm = lambda s: "".join(c for c in re.sub(r"\s+(jr|sr|ii|iii|iv|v)\.?$", "", str(s).lower()) if c.isalpha())
read = lambda f, e=None: json.load(open(f)) if os.path.exists(f) else e


def forecast(g, when):
    """(wind, temperature) forecast at kickoff for an outdoor game; None when there isn't one."""
    here = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(here, "..", "kickoff-wind.mjs")).read()
    at = {k: (a, b) for k, a, b in re.findall(r"([A-Z]{3}\d{2}): \[(-?[\d.]+), (-?[\d.]+)\]", src)}.get(g.stadium_id)
    if g.roof not in ("outdoors", "open") or not at: return None
    try:
        day = when.strftime("%Y-%m-%d")
        with urllib.request.urlopen(f"https://api.open-meteo.com/v1/forecast?latitude={at[0]}&longitude={at[1]}&hourly=temperature_2m,wind_speed_10m&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=UTC&start_date={day}&end_date={day}", timeout=60) as r: h = json.load(r)["hourly"]
        i = h["time"].index(when.strftime("%Y-%m-%dT%H:00")); return round(h["wind_speed_10m"][i] * 1.09), round(h["temperature_2m"][i])
    except Exception as e:
        print("no forecast", g.game_id, e); return None


def upcoming(W, S, P, I, G, board, starters, hurt, season, now):
    """Adds the games on the board as games still to play: this season's players on both teams who aren't ruled out."""
    G = G.copy(); G["espn"] = pd.to_numeric(G.espn, errors="coerce"); done = G.home_score.notna(); todo = {}; taken = set()
    for b in sorted(board, key=lambda b: b["date"]):
        when = datetime.fromisoformat(b["date"].replace("Z", "+00:00")); x = G.index[(G.espn == int(b["id"])) & ~done]
        if when < now or not len(x): continue
        i = x[0]; g = G.loc[i]
        if {g.home_team, g.away_team} & taken or pd.isna(g.spread_line) or pd.isna(g.total_line): continue  # no line yet: it learned with one
        taken |= {g.home_team, g.away_team}; todo[i] = b
        for side, q in ((starters.get("games") or {}).get(str(b["id"])) or {}).items(): G.loc[i, f"{side}_qb_id"] = q["qbId"]
        wx = forecast(g, when)
        if wx: G.loc[i, ["wind", "temp"]] = wx
    G = G[done | G.index.isin(todo)]; have = set(zip(W.season, W.week, W.team))  # a game counts once its box score is in
    w = S.game_id.map(dict(zip(G.game_id, zip(G.season, G.week)))); S = S[[isinstance(a, tuple) and (*a, t) in have for a, t in zip(w, S.team)]]
    if not todo: return S, I, G, todo
    espn = P.dropna(subset=["espn_id", "gsis_id"]).assign(e=lambda x: pd.to_numeric(x.espn_id, errors="coerce")); gs = dict(zip(espn.e, espn.gsis_id))
    status = {gs[int(k)]: v[3] for k, v in hurt.items() if k.isdigit() and int(k) in gs}
    now_ = S.assign(wk=S.game_id.str[5:7].astype(int))[S.game_id.str[:4] == str(season)].sort_values("wk").drop_duplicates("gsis_id", keep="last")
    rows, rep = [], []
    for i in todo:
        g = G.loc[i]
        for t in (g.home_team, g.away_team):
            for r in now_[now_.team == t].itertuples():
                st = status.get(r.gsis_id)
                if st in OUT or st == "Questionable": rep.append(dict(season=season, week=g.week, team=t, gsis_id=r.gsis_id, report_status="Out" if st in OUT else None))
                if st not in OUT: rows.append(dict(game_id=g.game_id, pfr_player_id=r.pfr_player_id, position=r.position, team=t, offense_pct=np.nan, defense_pct=np.nan, gsis_id=r.gsis_id, pfr_id=r.pfr_id, next=True))
    I = pd.concat([I, pd.DataFrame(rep)], ignore_index=True).drop_duplicates(["season", "week", "gsis_id"], keep="last")
    return pd.concat([S, pd.DataFrame(rows)], ignore_index=True), I, G, todo


def score(rows):
    """Per market: props, our average miss, the line's, and how often ours was closer (ties left out)."""
    out = {}
    for m in MARKETS:
        q = [r for r in rows if r[4] == m and r[7] is not None]
        if q: out[m] = [len(q), round(float(np.mean([abs(r[7] - r[5]) for r in q])), 2), round(float(np.mean([abs(r[7] - r[6]) for r in q])), 2), sum(abs(r[7] - r[5]) < abs(r[7] - r[6]) for r in q)]
    return out


def main():
    a = argparse.ArgumentParser(); a.add_argument("--site", required=True); a.add_argument("--data", required=True); a.add_argument("--cache", default="nflverse-cache")
    a.add_argument("--now"); a = a.parse_args(); now = datetime.fromisoformat(a.now) if a.now else datetime.now(timezone.utc); season = now.year - (now.month < 7)
    nfl = os.path.join(a.site, "nfl"); W, S, P, I, G = load(a.cache, season); board = read(f"{nfl}/upcoming.json", [])
    hurt = {}
    for f in sorted(glob.glob(f"{a.data}/injuries/nfl/*.json"))[-1:]:
        s = (read(f) or {}).get("snapshots") or []
        if s and now - datetime.fromisoformat(s[-1]["at"].replace("Z", "+00:00")) < timedelta(days=2): hurt = s[-1]["players"]
    S, I, G, todo = upcoming(W, S, P, I, G, board, read(f"{nfl}/qb-starters-{season}.json", {}), hurt, season, now)
    d, F = table(W, S, I, G); R = project(d, F, season)
    ids = {g: str(int(e)) for g, e in zip(G.game_id, pd.to_numeric(G.espn, errors="coerce")) if e == e}
    espn = {g: str(int(float(e))) for g, e in zip(P.gsis_id, P.espn_id) if isinstance(g, str) and e == e and e is not None}
    players, prec = {}, lambda x: round(float(x), 1)
    for r in R[R.next].itertuples():
        if r.gsis_id not in espn: continue
        p = players.setdefault((r.game_id, r.gsis_id), dict(id=espn[r.gsis_id], n=r.nm, t=ESPN.get(r.team, r.team), pos=r.position, g=ids[r.game_id], m={}, log={})); p["m"][r.m] = [prec(r.p), int(r.lo), int(r.hi)]
    mine = {}
    for (g, k) in players: mine.setdefault(k, []).append((g, k))
    for r in R[~R.next & R.gsis_id.isin(mine)].sort_values("week").itertuples():
        for z in mine[r.gsis_id]: players[z]["log"].setdefault(r.m, []).append([int(r.week), ESPN.get(r.opp, r.opp), prec(r.p), int(r.lo), int(r.hi), int(r.act)])
    hide = [m for m, v in MARKETS.items() if not v[4]]
    body = dict(season=season, updated=now.strftime("%Y-%m-%dT%H:%M:%SZ"), hidden=hide, games=[dict(id=b["id"], date=b["date"], name=b["name"]) for b in todo.values()], players=sorted(players.values(), key=lambda p: (p["g"], p["t"], p["n"])))
    json.dump(body, open(f"{nfl}/projections.json", "w"), separators=(",", ":"))
    # the log: a prop keeps the last number and line from before kickoff, then gets its result
    path = f"{nfl}/projection-log-{season}.json"; L = {(r[0], r[1], r[4]): r for r in (read(path) or {}).get("rows", [])}; by = {(p["g"], norm(p["n"]), p["t"]): p for p in players.values()}
    week = {ids[g]: int(w) for g, w in zip(G.game_id, G.week) if g in ids}
    for b in todo.values():
        for r in b["props"]:
            p = by.get((b["id"], norm(r[0]), r[1]))
            if p and r[2] in p["m"] and r[3] is not None: L[(b["id"], p["id"], r[2])] = [b["id"], p["id"], p["n"], p["t"], r[2], p["m"][r[2]][0], r[3], None]
    back = {v: k for k, v in espn.items()}; res = d[(d.season == season) & ~d.next]; box = {(ids.get(r.game_id), r.gsis_id): r for r in res.itertuples()}
    for r in L.values():
        x = box.get((r[0], back.get(r[1])))
        if r[7] is None and x is not None: r[7] = int(getattr(x, MARKETS[r[4]][2]))
    rows = sorted(L.values(), key=lambda r: (week.get(r[0], 99), r[0], r[3], r[2], r[4])); wks = sorted({week[r[0]] for r in rows if r[0] in week})
    json.dump(dict(season=season, updated=body["updated"], columns=["game", "player", "name", "team", "market", "ours", "line", "result"], score=["props", "our miss", "line's miss", "ours closer"], all=score(rows), weeks={w: score([r for r in rows if week.get(r[0]) == w]) for w in wks}, rows=rows), open(path, "w"), separators=(",", ":"))
    print(f"{len(todo)} games, {len(players)} players, {len(rows)} props logged, {sum(r[7] is not None for r in rows)} graded")
    return R


if __name__ == "__main__":
    main()
