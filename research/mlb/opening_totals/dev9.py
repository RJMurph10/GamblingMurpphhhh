from lib import *
import json,collections
exec(open('/home/claude/mb/dev2.py').read().split("if __name__")[0].replace("G2.pkl","G3.pkl")); g['T']=g.ar+g.hr
from scipy.stats import norm
# team totals: 2025 openers (two-sided) and 2026 px pairs
fixn={'NYY':'NYA','NYM':'NYN','CHW':'CHA','CWS':'CHA','CHC':'CHN','LAD':'LAN','SF':'SFN','SD':'SDN','STL':'SLN','KC':'KCA','TB':'TBA','LAA':'ANA','WSH':'WAS','OAK':'ATH','AZ':'ARI'}; fx=lambda t:fixn.get(t,t)
key={}
for r in g[g.season>=2024].itertuples(): key.setdefault((fx(r.home),fx(r.away),int(r.hr),int(r.ar)),[]).append((r.date,r.Index))
R=[];shown=0
for y in(2025,2026):
    for l in open(f'/home/claude/ml/h{y}.jsonl'):
        j=json.loads(l)
        if j.get('seasonType')!=2 or not j.get('final'): continue
        d=(pd.Timestamp(j['date'])-pd.Timedelta(hours=5)).tz_localize(None).normalize(); c=[i for dt,i in key.get((fx(j['home']['abbr']),fx(j['away']['abbr']),j['home']['score'],j['away']['score']),[]) if abs((dt-d).days)<=1]
        if not c: continue
        for bk,b in j['books'].items():
            rows=[x for x in b['rows'] if x['t'] in('Team Total Runs','1st 5 Innings Total Runs')]
            if y==2026 and shown<1 and rows: print(j['name'],rows[:8]); shown+=1
            if y==2025 and shown<2 and rows and shown==0: print(j['name'],rows[:8]); 
            for x in rows: R.append((c[0],y,bk,x['t'],x.get('tm'),x.get('a'),json.dumps(x)))
print(len(R)); pd.DataFrame(R).to_pickle('/home/claude/mb/R2.pkl')
# run line at the opener? which columns exist
o=pd.read_csv('/home/claude/mb/mlb-reference-data/odds_flat.csv',nrows=5); print(list(o.columns))
