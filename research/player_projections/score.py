import pandas as pd,numpy as np,sys
def pay(p): return 100/-p if p<0 else p/100
def go(L):
    R=pd.read_pickle(f'/tmp/all_{L}.pkl')
    if L=='cfb':
        R.loc[R.yr<2026,['o','u']]=-114.
    R['o']=R.o.astype(float).fillna(-114.);R['u']=R.u.astype(float).fillna(-114.)
    R['wu']=R.act<R.line;R['wo']=R.act>R.line;R=R[R.act!=R.line].copy()
    R['eu']=R.pu*R.u.map(lambda p:1+pay(p))-1;R['eo']=(1-R.pu)*R.o.map(lambda p:1+pay(p))-1
    R['ru']=np.where(R.wu,R.u.map(pay),-1);R['ro']=np.where(R.wo,R.o.map(pay),-1); R['gap']=(R.avg-R.line)/R.line; R['pg']=(R.mu-R.line)/R.line
    return R
def rec(q,s):
    if not len(q): return '-'
    r=q['r'+s];return f'{(r>0).sum()}-{(r<0).sum()} {r.sum():+.1f}u {100*r.mean():+.0f}%'
def sh(n,q,s): print(f'{n:26s}',' | '.join(f'{y}: {rec(q[q.yr==y],s)}' for y in(2024,2025,2026)),'| ALL',rec(q,s))
if __name__=='__main__':
  for L in sys.argv[1:]:
    R=go(L); print('#####',L)
    for m,q in R.groupby('m'):
        g=q.pu.clip(.02,.98); iu=q.u.map(lambda p:1/(1+pay(p)));io=q.o.map(lambda p:1/(1+pay(p)));b=iu/(iu+io); w=q.wu.astype(float); ll=lambda p:-(w*np.log(p)+(1-w)*np.log(1-p)).mean()
        print(f'{m} n={len(q)} miss: model {abs(q.act-q.mu).mean():.2f} line {abs(q.act-q.line).mean():.2f} avg {abs(q.act-q.avg).mean():.2f} | logloss model {ll(g):.4f} book {ll(b):.4f}')
    for s,nm in(('u','UNDER'),('o','OVER')):
        for lo,hi in((.05,.12),(.12,.2),(.2,9)): sh(f'{nm} edge {lo:.0%}-{hi:.0%}',R[(R['e'+s]>=lo)&(R['e'+s]<hi)],s)
        for m,q in R.groupby('m'): sh(f'  {nm} {m} 10%+',q[q['e'+s]>=.1],s)
