from cal import *
import warnings; warnings.filterwarnings('ignore')
d=pd.read_pickle('G.pkl')
def go(nm,q):
    print('==',nm,len(q)); q=q[q.m.between(.05,.95)&q.p.between(.01,.99)]
    F={'shrink':lambda z:np.c_[lg(z.p)],'blend':lambda z:np.c_[lg(z.m),lg(z.p)]}
    ft=lambda X,y:minimize(lambda t:np.logaddexp(0,X@t).sum()-(y*(X@t)).sum(),np.zeros(X.shape[1]),jac=lambda t:X.T@(sig(X@t)-y)).x
    for te in(2024,2025,2026):
        tr,t=q[q.s<te],q[q.s==te]; print(te); cal('now',t.p,t.y)
        for n,f in F.items(): w=ft(f(tr),tr.y.values) if len(tr)>500 else None; 
        for n,f in F.items():
            if len(tr)>500: w=ft(f(tr),tr.y.values); cal(f'{n} {w.round(2)}',sig(f(t)@w),t.y)
        cal('market',t.m,t.y)
    for n,f in F.items(): print('  all seasons weights',n,ft(f(q),q.y.values).round(3))
q=d[d.ct.notna()&(d['T']!=d.ct)&d.co.notna()&d.cu.notna()].copy(); q['p']=q.poc; q['y']=(q['T']>q.ct)*1.; q['m']=im(q.co)/(im(q.co)+im(q.cu)); go('TOTAL',q)
q=d[d.csh.notna()&d.csa.notna()&d.cs.abs().eq(1.5)].copy(); q['p']=np.where(q.cs<0,q.hm15,q.hp15); q['y']=(q.mar+q.cs>0)*1.; q['m']=im(q.csh)/(im(q.csh)+im(q.csa)); go('RUN LINE',q)
q=d[d.cmh.notna()&d.cma.notna()].copy(); q['p']=q.pH; q['y']=(q.mar>0)*1.; q['m']=im(q.cmh)/(im(q.cmh)+im(q.cma)); go('ML',q)
