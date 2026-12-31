import pandas as pd,numpy as np,t3
from t3 import dec
d=t3.load('nhl')
for per in('firstperiod','secondperiod','thirdperiod'):
    for b in('dk','op'):
        g=d[(d.per==per)&d[b+'_mh'].notna()&d[b+'_ma'].notna()];
        if len(g)<50: continue
        s=(1/dec(g[b+'_mh'])+1/dec(g[b+'_ma']));u=[np.where(g.h>g.a,dec(g[b+'_mh'])-1,-1),np.where(g.a>g.h,dec(g[b+'_ma'])-1,-1)];print(per,b,len(g),'two prices add to',round(np.median(s),2),'ties',f'{np.mean(g.h==g.a):.0%}','return with ties losing',f'{np.mean(u):+.1%}')
# model: period results of past games with a similar full-game line
H=pd.read_pickle('nflh.pkl');H=H[H.season<2024]
nfl=pd.DataFrame(dict(fs=-H.spread_line,ft=H.total_line))
prev=(0,0)
for i in(1,2,3,4):
    h,a=H[f'h{i}'],H[f'a{i}'];nfl[f'm{i}']=(h-prev[0])-(a-prev[1]);nfl[f't{i}']=(h-prev[0])+(a-prev[1]);prev=(h,a)
nfl['m12']=H.h2-H.a2;nfl['t12']=H.h2+H.a2
import json
m=pd.read_parquet('/tmp/cf/m.parquet');m=m[m.status_type_completed.astype(str)=='True'];L={r.id:r for r in m.itertuples()};R=[]
for y in range(2013,2024):
    for r in json.load(open(f'/home/claude/nbaprops/src/data/cfb/seasons/{y}.json')):
        g=L.get(r[0])
        if g is None or r[8] is None or r[9] is None: continue
        try: h=[x['value'] for x in g.home_linescores];a=[x['value'] for x in g.away_linescores]
        except TypeError: continue
        if len(h)>=4 and len(a)>=4: R.append([r[8],r[9]]+[v for i in range(4) for v in(h[i]-a[i],h[i]+a[i])]+[h[0]+h[1]-a[0]-a[1],h[0]+h[1]+a[0]+a[1]])
cfb=pd.DataFrame(R,columns=['fs','ft']+[f'{c}{i}' for i in(1,2,3,4) for c in'mt']+['m12','t12'])
N=[];import gzip
for y in('2022-23','2023-24'):
    C={l['id']:l['close'] for l in json.load(open(f'ph/nba-lines/nba-lines-{y}.json'))}
    for l in gzip.open(f'ph/nba/{y}.jsonl.gz','rt'):
        q=json.loads(l);c=C.get(q['id']);s=q.get('ls')
        if c and s and c[0] is not None and c[1] is not None and len(s['home'])>3: h,a=s['home'],s['away'];N.append([c[0],c[1]]+[v for i in range(4) for v in(h[i]-a[i],h[i]+a[i])]+[h[0]+h[1]-a[0]-a[1],h[0]+h[1]+a[0]+a[1]])
nba=pd.DataFrame(N,columns=cfb.columns)
K={'firstquarter':'1','secondquarter':'2','thirdquarter':'3','fourthquarter':'4','firsthalf':'12'}
for lg,tr,(ws,wt) in(('nfl',nfl,(1.5,2)),('ncaaf',cfb,(2.5,3)),('nba',nba,(2,4))):
    # both directions: a -6 road favorite is a mirror of a -6 home favorite only up to home field, so keep home/away as is
    d=t3.load(lg);print('==',lg,'learned from',len(tr),'older games')
    for b in('dk','op'):
        O=[]
        for r in d[d.fs.notna()&d.ft.notna()].to_dict('records'):
            fs,ft=(r['fs'],r['ft']) if b=='dk' else (r['os'],r['ot'])
            if fs is None or ft is None or fs!=fs or ft!=ft: continue
            w=np.exp(-.5*((tr.fs-fs)/ws)**2-.5*((tr.ft-ft)/wt)**2).values
            if w.sum()<15: continue
            w=w/w.sum();k=K[r['per']];mm=tr['m'+k].values;tt=tr['t'+k].values;am,at=r['h']-r['a'],r['h']+r['a']
            for mk,ln,o1,o2,v,act in(('spread',r[b+'_s'],r[b+'_sh'],r[b+'_sa'],mm,am),('total',None if r[b+'_t'] is None else -(r[b+'_t'] if r[b+'_t']==r[b+'_t'] else np.nan),r[b+'_to'],r[b+'_tu'],tt,at),('ml',0,r[b+'_mh'],r[b+'_ma'],mm,am)):
                if ln is None or ln!=ln or o1!=o1 or o2!=o2 or o1 is None or o2 is None or min(abs(o1),abs(o2))<100 or max(abs(o1),abs(o2))>400: continue
                x=v+ln;p1=w[x>0].sum();p2=w[x<0].sum();e1=p1*(dec(o1)-1)-p2;e2=p2*(dec(o2)-1)-p1;s,e,o=(1,e1,o1) if e1>e2 else (-1,e2,o2);z=(act+ln)*s
                O.append((r['season'],r['per'],mk,s,e,0 if z==0 else dec(o)-1 if z>0 else -1))
        O=pd.DataFrame(O,columns='season per mk s e u'.split())
        for c in(0,.05,.1):
            z=O[O.e>c];print(b,f'edge>{c:.0%}',len(z),f'{z.u.mean():+.1%}',' '.join(f'{y%100}:{v:+.0%}' for y,v in z.groupby('season').u.mean().items()))
        z=O[O.e>.05];y=z.groupby(['per','mk']).u.agg(['size','mean']);ys=z.groupby(['per','mk','season']).u.mean().unstack();good=(ys>0).all(axis=1)
        print('   up every season at 5%:',[(*i,int(y.loc[i,'size']),f"{y.loc[i,'mean']:+.1%}") for i in y.index if good[i] and y.loc[i,'size']>40])
