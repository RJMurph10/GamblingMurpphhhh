import pandas as pd,numpy as np
def pay(p): return 100/-p if p<0 else p/100
R=pd.read_pickle('/tmp/fit.pkl')
for s in 'ou': R[s]=R[s].astype(float).fillna(-114.)
R=R[R.act!=R.line].copy(); R['wu']=R.act<R.line
R['eu']=R.pu*R.u.map(lambda p:1+pay(p))-1;R['eo']=(1-R.pu)*R.o.map(lambda p:1+pay(p))-1
R['ru']=np.where(R.wu,R.u.map(pay),-1);R['ro']=np.where(~R.wu,R.o.map(pay),-1);R['bowl']=((R.t.dt.month==12)&(R.t.dt.day>=14))|(R.t.dt.month==1); R['gap']=(R.avg-R.line)/R.line
iu=R.u.map(lambda p:1/(1+pay(p)));io=R.o.map(lambda p:1/(1+pay(p)));R['pb']=iu/(iu+io)
def rec(q,s):
    if not len(q): return '-'
    r=q['r'+s];return f'{(r>0).sum()}-{(r<0).sum()} {r.sum():+.1f} {100*r.mean():+.0f}%'
def sh(n,q,s='u'): print(f'{n:32s}',' | '.join(f'{y%100}: {rec(q[q.yr==y],s)}' for y in(2024,2025,2026)),'| ALL',rec(q,s))
