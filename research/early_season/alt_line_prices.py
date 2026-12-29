import json,glob,collections,numpy as np,pandas as pd,sys,io,contextlib
dec=lambda p:1+p/100 if p>0 else 1+100/-p; NN={}
F=collections.defaultdict(dict)
for l in('nba','nhl'):
    for f in glob.glob(f'/tmp/alt/data/{l}/2026-27/*.json'):
        d=json.load(open(f)); 
        if d.get('final'): F[l][(d['date'][:10],d['home']['name'])]=(d['final']['home'],d['final']['away'])
import subprocess; NFL=pd.read_csv('/home/claude/roi/fb/football.csv',low_memory=False); print([c for c in NFL.columns]); 
rows=[]
def pts(b,side):  # {line: price}
    return {float(a):float(p) for a,p in b if abs(p)>=100}
for l in('nba','nhl','nfl'):
    last={}
    for f in sorted(glob.glob(f'/tmp/alt/alt-lines/{l}/*.json')):
        d=json.load(open(f))
        for g in d['games']:
            if g['commence']>d['at']: last[g['id']]=(d['at'],g)
    for at,g in last.values():
        L=g['ladders']
        for mk,op in(('under','over'),('over','under'),('home-spread','away-spread'),('away-spread','home-spread')):
            for bk,b in(L.get(mk) or {}).items():
                a=pts(b,0); o=pts((L.get(op) or {}).get(bk,[]),0)
                if len(a)<6 or not o: continue
                s=1 if 'er' in mk and 'spread' not in mk else -1
                both=[(abs(1/dec(p)-1/dec(o[s*x])),x) for x,p in a.items() if s*x in o]
                if not both: continue
                m=min(both)[1]
                if min(both)[0]>.08: continue
                for x,p in a.items():
                    easier=(x-m) if mk!='over' else (m-x); q=o.get(s*x); rows.append((l,g['id'],g['home'],g['commence'][:10],mk,bk,m,x,easier,p,1/dec(p),(1/dec(p))/(1/dec(p)+1/dec(q)) if q else np.nan,(1/dec(p)+1/dec(q)-1) if q else np.nan))
A=pd.DataFrame(rows,columns='lg id home day mk bk main x easier price imp fair hold'.split()); A.to_pickle('/tmp/alt.pkl'); print(A.groupby('lg').id.nunique())
A['t']=np.where(A.mk.str.contains('spread'),'spread',A.mk)
for l,ks in(('nba',(-6,-4,-2,0,2,4,6,8,10,15)),('nfl',(-7,-4,-3,0,3,4,6,7,10)),('nhl',(-1,0,1,2))):
    for t in('under','over','spread'):
        q=A[(A.lg==l)&(A.t==t)]; print(l,t,' '.join(f'{k:+}: {z.price.median():.0f} (cut {100*z.hold.median():.1f}%, n{z.id.nunique()})' for k in ks for z in[q[q.easier==k]] if len(z)>5))
