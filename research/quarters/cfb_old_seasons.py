# college football: first-quarter unders in close games, on older seasons (ESPN quarter scores, 2013-2023)
import pandas as pd,numpy as np,json,glob,sys;sys.path.insert(0,'/tmp/q');import t3
m=pd.read_parquet('/tmp/cf/m.parquet');m=m[m.status_type_completed.astype(str)=='True'];L={r.id:r for r in m.itertuples()}
R=[]
for y in range(2013,2026):
    for r in json.load(open(f'/home/claude/nbaprops/src/data/cfb/seasons/{y}.json')):
        g=L.get(r[0]);
        if g is None or r[8] is None or r[9] is None: continue
        try: h=[x['value'] for x in g.home_linescores];a=[x['value'] for x in g.away_linescores]
        except TypeError: continue
        if len(h)<4 or len(a)<4: continue
        R.append((y,r[8],r[9],h[0]+a[0],h[1]+a[1],h[2]+a[2],h[3]+a[3],h[0]-a[0],h[0]+h[1]-a[0]-a[1],r[7]))
R=pd.DataFrame(R,columns='season fs ft q1 q2 q3 q4 m1 mh neu'.split());R.to_pickle('/tmp/q/cfbh.pkl')
d=t3.load('ncaaf');z=d[(d.per=='firstquarter')&d.dk_t.notna()&d.ft.notna()]
tab=z.assign(b=(z.ft/2).round()*2).groupby('b').agg(l=('dk_t','median'),n=('dk_t','size'),o=('dk_to','median'),u=('dk_tu','median'),act=('h',lambda s:(s+z.loc[s.index,'a']).mean()));print(tab[tab.n>20].to_string())
R['l']=((R.ft/2).round()*2).map(tab[tab.n>=5].l);R['c']=R.fs.abs()<=5.5
print(R[R.season<2024].dropna(subset=['l']).assign(un=lambda x:x.q1<x.l,ov=lambda x:x.q1>x.l).groupby(['c',pd.cut(R.season,[2012,2016,2019,2023])])[['un','ov','q1']].mean().round(3).to_string())
