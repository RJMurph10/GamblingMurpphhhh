from lib import *
import json,collections,re
g=pd.read_pickle('/home/claude/mb/G3.pkl'); g['T']=g.ar+g.hr
fixn={'NYY':'NYA','NYM':'NYN','CHW':'CHA','CWS':'CHA','CHC':'CHN','LAD':'LAN','SF':'SFN','SD':'SDN','STL':'SLN','KC':'KCA','TB':'TBA','LAA':'ANA','WSH':'WAS','OAK':'ATH','AZ':'ARI'}; fx=lambda t:fixn.get(t,t)
key={}
for r in g[g.season>=2024].itertuples(): key.setdefault((fx(r.home),fx(r.away),int(r.hr),int(r.ar)),[]).append((r.date,r.Index))
C=collections.Counter(); R=[]
for y in(2024,2025,2026):
    for l in open(f'/home/claude/ml/h{y}.jsonl'):
        j=json.loads(l)
        if j.get('seasonType')!=2 or not j.get('final'): continue
        d=(pd.Timestamp(j['date'])-pd.Timedelta(hours=5)).tz_localize(None).normalize(); c=[i for dt,i in key.get((fx(j['home']['abbr']),fx(j['away']['abbr']),j['home']['score'],j['away']['score']),[]) if abs((dt-d).days)<=1]
        if not c: continue
        for bk,b in j['books'].items():
            Q=collections.defaultdict(lambda:[None,None])
            for x in b['rows']:
                if x.get('a'): continue
                C[(y,x['t'])]+=1; op=x.get('op')
                if op and op[0] is not None and op[0]!=0 and re.search('Total|Over|Runs',x['t']):
                    k=(x['t'],x.get('tm'),op[0])
                    if op[1] is not None: Q[k][0]=op[1]
                    if op[2] is not None: Q[k][1]=op[2]
            for (t,tm,L),(ov,un) in Q.items():
                if ov is not None and un is not None: R.append((c[0],y,bk,t,tm,L,ov,un))
for k,v in sorted(C.items(),key=lambda z:-z[1])[:45]: print(k,v)
R=pd.DataFrame(R,columns='i y bk t tm L ov un'.split()); print(R.groupby(['y','t']).L.agg(['size','mean']).to_string()); R.to_pickle('/home/claude/mb/R.pkl')
