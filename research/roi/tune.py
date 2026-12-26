"""Blind ROI tuning. choose() only ever sees the seasons it is given; held-out seasons are graded once, for what it chose."""
import pandas as pd,numpy as np,itertools
def st(x):
    n=(x.p!=0).sum()
    if n==0: return 0,0,0,0
    a=x.p.groupby(x.gid).agg(['sum','size']); m=x.p.mean(); se=np.sqrt(((a['sum']-m*a['size'])**2).sum())/len(x); return n,m,m/se if se else 0,x.p.sum()
def f(x): n,m,t,u=st(x); return f'{(x.p>0).sum()}-{(x.p<0).sum()} {100*(x.p>0).sum()/max(n,1):.1f}% {u:+.0f}u ROI {100*m:+.1f}%'
def seas(x): return ' | '.join(f"{s[2:] if len(s)>4 else s} {(g.p>0).sum()}-{(g.p<0).sum()} {g.p.sum():+.0f}u {100*g.p.mean():+.0f}%" for s,g in x.groupby('s'))
def cells(x,dims): return {(d,v):(x[d]==v).values for d in dims for v in sorted(x[d].dropna().unique(),key=str)}
def drops(x,dims,k=.05):   # slices that lost: at least 5% of bets, ROI under 0, half or more of their seasons down
    out=[]
    for c,m in cells(x,dims).items():
        y=x[m]
        if m.sum()<max(60,k*len(x)): continue
        if y.p.mean()<0 and np.mean([g.p.sum()<0 for _,g in y.groupby('s') if len(g)>=20] or [0])>=.5: out.append((y.p.mean(),c))
    return [c for _,c in sorted(out)]
def top(x,dims,mn):       # best one or two conditions by the ROI we'd still expect after shrinking toward the rule's own ROI
    C=cells(x,dims); base=x.p.mean(); sd=x.p.std(); best=[]
    for r in(1,2):
        for a in itertools.combinations(C,r):
            if r==2 and a[0][0]==a[1][0]: continue
            m=np.logical_and.reduce([C[i] for i in a]); n=m.sum()
            if n<mn: continue
            y=x[m]; g=[z.p.sum()>0 for _,z in y.groupby('s') if len(z)>=15]
            if g and np.mean(g)<1: continue
            roi=y.p.mean(); lcb=roi-1.3*sd/np.sqrt(n)
            if roi>base: best.append((lcb,a,n))
    return sorted(best,key=lambda z:-z[0])[:3]
def ap(x,cs): return np.logical_and.reduce([(x[d]==v).values for d,v in cs]) if cs else np.ones(len(x),bool)
def go(name,x,dims,order,first,mn):
    print(f'\n######## {name}: all {f(x)}\n   {seas(x)}'); W=[];WD=[];WB=[]
    for i in range(first,len(order)):
        tr,te=x[x.s.isin(order[:i])],x[x.s==order[i]]
        if len(tr)<300 or not len(te): continue
        D=drops(tr,dims); keep=~np.logical_or.reduce([ap(te,[c]) for c in D]) if D else np.ones(len(te),bool); kt=~np.logical_or.reduce([ap(tr,[c]) for c in D]) if D else np.ones(len(tr),bool)
        T=top(tr[kt],dims,mn); 
        print(f' tune on {order[0]}..{order[i-1]} -> {order[i]}: as is {f(te)}\n    drop {[f"{d}={v}" for d,v in D]}: kept {f(te[keep])} | dropped {f(te[~keep])}')
        WB.append(te); WD.append(te[keep])
        for j,(l,a,n) in enumerate(T):
            y=te[keep]; y=y[ap(y,a)]; print(f'    top{j+1} {[f"{d}={v}" for d,v in a]} (tuned {f(tr[kt][ap(tr[kt],a)])}) -> BLIND {f(y)}')
            if j==0: W.append(y)
    if WB: print(' >>> walk-forward total: as is',f(pd.concat(WB)),'| after drops',f(pd.concat(WD)),'| best tier',f(pd.concat(W)) if W else '')
