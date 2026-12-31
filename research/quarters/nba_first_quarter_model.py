import json,gzip,pandas as pd,numpy as np
from t3 import dec
Q=pd.read_pickle('nbaq.pkl');R=pd.read_pickle('nba1q.pkl');tot={(g,a,k):t for g,a,k,t in Q[['g','a','k','tot']].itertuples(index=False)}
ok=[];dt={}
for l in gzip.open('ph/nba/2026-27.jsonl.gz','rt'):
    d=json.loads(l);dt[d['id']]=d['date']
    for a,b in d['box'].items():
        s=b.get('s') or {}
        for k,c in(('Points','PTS'),('Rebounds','REB'),('Assists','AST')):
            if c in s and (d['id'],a,k) in tot: ok.append((k,float(s[c])-tot[(d['id'],a,k)]))
o=pd.DataFrame(ok,columns=['k','e']);print('box minus play-by-play',o.groupby('k').e.agg(['size','mean',lambda s:(s==0).mean()]).round(3).to_string())
# prior: this season's games before, with last season as a start
Q['d']=Q.g.map(dt).fillna('2026-01-01');Q=Q.sort_values('d');H={k:(v.d.values,v[1].values) for k,v in Q.groupby(['a','k'])}
P=[]
for r in R.itertuples():
    h=H.get((r.a,r.k));
    if h is None: P.append((np.nan,0,np.nan));continue
    x=h[1][h[0]<r.date];P.append(((( x[-40:]>=r.need).sum()+8*r.imp*.85)/(len(x[-40:])+8),len(x),np.mean(x[-40:]) if len(x) else np.nan))
R[['p','n','avg']]=P;R['ev']=R.p*dec(R.pr)-1;R=R[R.n>=10]
for c in(-1,-.1,0,.05,.1,.2): z=R[R.ev>c];print(f'our chance beats price by {c:+.0%}:',len(z),f'{z.u.mean():+.1%}',{k:(len(v),f'{v.u.mean():+.0%}') for k,v in z.groupby('k')},'halves',[f'{x.mean():+.0%}' for x in np.array_split(z.sort_values('date').u.values,2)])
print('plus money 3+ points',R[(R.k=='Points')&(R.need==3)].groupby(R.pr>100).u.agg(['size','mean']).round(3).to_string())
