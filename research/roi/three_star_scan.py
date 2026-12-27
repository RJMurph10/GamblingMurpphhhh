import pandas as pd,numpy as np,itertools,warnings; warnings.filterwarnings('ignore')
P=lambda v:np.where(v>0,1/1.1,np.where(v<0,-1.,0.)); cu=lambda s,b,l:pd.cut(s,b,labels=l).astype(str)
def zz(p): p=np.asarray(p,float); return p.mean()/(p.std()/len(p)**.5) if len(p)>3 and p.std()>0 else 0
def st(q): return f"{(q.p>0).sum()}-{(q.p<0).sum()} {100*q.p.mean():+.1f}%" if len(q) else '0-0'
def line(n,q,new):
    y=q.groupby('s').p.agg(['size','sum']); y=y[y['size']>=5]; L=y.tail(5); a,b=q[~q.s.isin(new)],q[q.s.isin(new)]; l5=q[q.s.isin(L.index)]; top=(L['sum']>0).all() and len(L)>=3 and len(q)>=100 and l5.p.mean()>=.1 and q.p.mean()>=.1 and zz(q.p)>1.96
    return f"{n:50s} old {st(a):17s}| new {st(b):17s} {b.p.sum():+.1f}u | up {(L['sum']>0).sum()}/{len(L)} all n={len(q)} {100*q.p.mean():+.1f}% z={zz(q.p):.1f}{'  <<<' if top and b.p.sum()>0 else ''}"
def scan(name,q,dims,new,mn,k=4):
    q=q[q.p.notna()].copy(); q['s']=q.s.astype(str); new=[str(x) for x in new]; print('\n##',line(name,q,new)); C={}
    for d in dims:
        for v in q[d].dropna().unique():
            if str(v)!='nan': C[(d,v)]=(q[d]==v).values
    old=~q.s.isin(new).values; R=[]
    for r in(1,2):
        for c in itertools.combinations(C,r):
            if r==2 and c[0][0]==c[1][0]: continue
            m=np.logical_and.reduce([C[x] for x in c]); a=q[m&old]
            if len(a)<mn or a.p.mean()<=q[old].p.mean(): continue
            if any(g.p.sum()<=0 for _,g in a.groupby('s') if len(g)>=10): continue
            R.append((zz(a.p),' & '.join(f'{d}={v}' for d,v in c),q[m]))
    R.sort(key=lambda t:-t[0]); 
    for t,n,x in R[:k]: print(f' t={t:.1f}',line(n,x,new))
    if R: print(f'   {len(R)} slices beat the rule before; on new seasons they averaged {100*np.mean([x[x.s.isin(new)].p.mean() for _,_,x in R if x.s.isin(new).any()]):+.1f}% vs the rule {100*q[q.s.isin(new)].p.mean():+.1f}%')
