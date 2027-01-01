src=open('/tmp/w18/ov.py').read()
import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(src)
G0=pd.read_csv('/tmp/w18/games.csv',low_memory=False)
for c in('home_team','away_team'):G0[c]=G0[c].replace(fx)
W={}
for r in G0.itertuples():
    w=0 if r.roof in('dome','closed') else (r.wind if r.wind==r.wind else None)
    W[(r.season,r.week,r.home_team)]=W[(r.season,r.week,r.away_team)]=w
b['wind']=[W.get((r.season,r.sec,r.team)) for r in b.itertuples()]
sig=b.cand&((b.move<=-4)|b.sat)
for nm,s in(('line or qb',sig),('line only',b.cand&(b.move<=-4))):
    x=b[s];k=x.season.astype(str)+x[['team','opp']].apply(lambda r:'-'.join(sorted(r)),axis=1);x=x[k.map(k.value_counts())==1];h=x[(x.h==1)|(x.oa>=23)];c=h[~(h.wind>=10)]
    for l,z in((nm+' all wind',h),(nm+' wind<10',c),(nm+' wind10+',h[h.wind>=10])):
        rec(z,l);rec(z[z.season>=2018],'   2018+');rec(z[z.season>=2022],'   2022+')
    print(c[c.season>=2018].assign(o=c.tot-c.tl)[['season','team','opp','h','move','sat','tl','tot','o']].round(1).to_string())
