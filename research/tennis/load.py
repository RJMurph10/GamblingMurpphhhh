import pandas as pd,numpy as np,re
d=pd.read_csv('/home/claude/ext/tennis-history-data/data/odds/atp_wta_match_odds.csv',low_memory=False)
d.columns=['id','date','tn','tid','cat','tour','surf','rd','p1','i1','p2','i2','o1','o2','c1','c2','win','score','dur']
d['dt']=pd.to_datetime(d.date,errors='coerce'); d=d[d.dt.notna()&d.win.notna()&d.dt.lt('2026-10-27')].sort_values(['dt','id']).drop_duplicates('id').reset_index(drop=True)
d['y']=(d.win==d.i1).astype(int); d=d[(d.win==d.i1)|(d.win==d.i2)]
sc=d.score.fillna('').astype(str); 
def done(s):
    try: S=[tuple(int(re.sub(r'\(.*?\)','',z)) for z in t.split('-')) for t in s.split()]
    except Exception: return None
    if not S or any(len(t)!=2 for t in S): return None
    w=[sum(a>b for a,b in S),sum(b>a for a,b in S)]; return S if max(w)>=2 and all(max(a,b)>=6 for a,b in S) else None
S=[done(s) for s in sc]; d['ok']=[s is not None for s in S]
d['g1']=[sum(a for a,b in s) if s else np.nan for s in S]; d['g2']=[sum(b for a,b in s) if s else np.nan for s in S]
print(d.cat.value_counts().to_string()); print(d.groupby([d.dt.dt.year,'tour']).size()); print('ok',d.ok.mean(),'score blank',(sc=='').mean()); print(d[~d.ok].score.value_counts().head(12))
for a,b in(('o1','o2'),('c1','c2')):
    d[a]=pd.to_numeric(d[a],errors='coerce'); d[b]=pd.to_numeric(d[b],errors='coerce'); s=1/d[a]+1/d[b]; d['m'+a[0]]=s; d['p'+a[0]]=1/d[a]/s
print(d[['mo','mc']].describe().to_string())
d.to_pickle('/home/claude/rs/ten.pkl')
v=d[(d.mo.between(1.0,1.14))&(d.mc.between(1.0,1.14))]
ll=lambda p,y:-np.mean(y*np.log(p.clip(1e-4,1-1e-4))+(1-y)*np.log((1-p).clip(1e-4,1-1e-4)))
print(v.groupby(['cat',v.dt.dt.year]).apply(lambda g:pd.Series(dict(n=len(g),mo=g.mo.mean(),mc=g.mc.mean(),llo=ll(g.po,g.y),llc=ll(g.pc,g.y),y=g.y.mean()))).to_string())
