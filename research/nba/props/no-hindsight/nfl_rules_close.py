import json,glob,re,pandas as pd,numpy as np
pay=lambda o:o/100 if o>0 else 100/-o
nm=lambda s:re.sub(r'\b(jr|sr|ii|iii|iv|v)\b','',re.sub(r'[^a-z ]','',s.lower())).replace(' ','')
P=[p for p in json.load(open('/tmp/nfl/replay.json')) if p['league']=='nfl' and p.get('result') in('win','loss','push')]
C={}; L={}
for f in glob.glob('/tmp/nfl/nfl/closed/*.json'):
    g=json.load(open(f)); g=g[0] if isinstance(g,list) else g
    for r in g['props']: C[(str(g['id']),nm(r[0]),r[2])]=r[3:7]
for f in glob.glob('/home/claude/lh/repo/data/nfl/2026/*.json'):
    g=json.load(open(f)); 
    for w in('open','close'):
        z=(g.get('props') or {}).get(w)
        if z: L[(str(g['id']),w)]=(pd.Timestamp(g['date'])-pd.Timestamp(z['at'])).total_seconds()/3600
R=[]
for p in P:
    c=C.get((p['id'],nm(p['player']),p['market'])); o=pay(p['price']) if p['result']=='win' else -1 if p['result']=='loss' else 0
    if not c or c[0] is None: R.append((p['lead'],o,np.nan,np.nan,np.nan,0)); continue
    ln,ov,un,opn=(list(c)+[None])[:4]; pr=un if p['side']=='under' else ov; a=p['actual']; s=1 if p['side']=='under' else -1
    cl=np.nan if pr is None or abs(pr)<100 else 0 if a==ln else pay(pr) if (a<ln if s==1 else a>ln) else -1; R.append((p['lead'],o,cl,(p['line']-ln)*s,None if opn is None else (opn-p['line']),1))
D=pd.DataFrame(R,columns='lead op cl mv vsopen m'.split()); D['vsopen']=D.vsopen.astype(float); print('site line equals first opener',(D.vsopen==0).mean().round(2),'missing',D.vsopen.isna().mean().round(2),'equals close',(D.mv==0).sum()/D.mv.notna().sum())
for l,x in list(D.groupby('lead'))+[('ALL',D)]:
    y=x[x.cl.notna()]; print(f"{l:11s} n{len(x)} {x.op.sum():+.1f}u {x.op.mean()*100:+.0f}% | with closing price n{len(y)}: first line {y.op.sum():+.1f}u ({y.op.mean()*100:+.0f}%), close {y.cl.sum():+.1f}u ({y.cl.mean()*100:+.0f}%), moved our way {(y.mv>0).mean()*100:.0f}% against {(y.mv<0).mean()*100:.0f}%")
print('injury report rule timing',{w:round(np.median([v for (g,k),v in L.items() if k==w])) for w in('open','close')})
