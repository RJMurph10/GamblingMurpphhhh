import json,glob,pandas as pd,numpy as np; from mod import imp,pay,rep,key,E2N
exec(open('/home/claude/hp/lines.py').read().split("names=Counter()")[0]); 
def lab(t):
    t0=t.lower()
    if 'milestone' in t0 or 'period' in t0: return None
    return 'Shots on goal' if 'shots on goal' in t0 or t0.startswith('total shots') else 'Blocked shots' if 'block' in t0 else 'Saves' if 'save' in t0 else None
src=open('/home/claude/hp/lines.py').read(); L={}; from collections import Counter; names=Counter(); exec(src[src.index('def main('):src.index('L={}')])
O=[]
for f in glob.glob('/home/claude/lh/repo/data/nhl/2026-27/*.json'):
    g=json.load(open(f)); p=g.get('props') or {}; nmz=g.get('names') or {}
    for w,k in(('open','op'),('open','cur'),('close','cur')):
        z=p.get(w)
        if not z or not z.get('rows'): continue
        hb=(pd.Timestamp(g['date'])-pd.Timestamp(z['at'])).total_seconds()/3600
        if hb<0: continue
        for (a,m),(bal,l,o,u) in main(z['rows'],k).items():
            n=nmz.get(str(a)); 
            if n: O.append((str(g['id']),w+'_'+k,key(n[0]),E2N.get(n[1],n[1]),m,l,o,u,hb))
O=pd.DataFrame(O,columns=['gid','w','k','tm','mkt','l2','o2','u2','hb']); print(O.groupby('w').hb.describe().round(1).to_string()); A=pd.read_pickle('A.pkl')
for mk,e in(('Shots on goal',.03),('Blocked shots',.01),('Saves',.01)):
    q=A[mk]; q=q[(q.side=='under')&(q.e>e)&(q.s=='2026-27')]; print('==',mk,'unders',e); rep('  saved line',q)
    for w in('open_op','open_cur','close_cur'):
        x=q.merge(O[(O.w==w)&(O.mkt==mk)],on=['gid','k','tm']); x=x[x.u2.between(-300,250)]
        if len(x)<20: print('  ',w,len(x)); continue
        p=np.where(x.act==x.l2,0,np.where(x.act<x.l2,pay(x.u2.to_numpy(float)),-1)); print(f'   {w}: n{len(x)} saved {x.p.mean()*100:+.1f}% there {p.mean()*100:+.1f}% ({p.sum():+.1f}u) same line {100*(x.l2==x.line).mean():.0f}% same price {100*(x.u2==x.u).mean():.0f}%')
