import pandas as pd,numpy as np,json
from scipy.optimize import minimize
d=pd.read_pickle('L.pkl').merge(pd.DataFrame(json.load(open('/tmp/mlbp.json')),columns='gid pH ra rh poc poo hm15 hp15'.split()),on='gid'); im=lambda p:np.where(p<0,-p/(100-p),100/(100+p)); lg=lambda p:np.log(np.clip(p,.01,.99)/(1-np.clip(p,.01,.99))); sig=lambda z:1/(1+np.exp(-z)); pay=lambda p:np.where(p<0,100/-p,p/100); LL=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean()
def fit(X,y): return minimize(lambda t:np.logaddexp(0,X@t).sum()-(y*(X@t)).sum(),np.zeros(X.shape[1]),jac=lambda t:X.T@(sig(X@t)-y)).x
def cal(l,p,y):
    p,y=np.asarray(p),np.asarray(y); f=np.maximum(p,1-p); w=np.where(p>.5,y,1-y); print(f'  {l:34s} n{len(y)} logloss {LL(p,y):.4f} shown {f.mean()*100:.1f} real {w.mean()*100:.1f} |',' '.join(f'{a*100:.0f}+:{f[(f>=a)&(f<b)].mean()*100:.0f}/{w[(f>=a)&(f<b)].mean()*100:.0f}({((f>=a)&(f<b)).sum()})' for a,b in((.5,.55),(.55,.6),(.6,.65),(.65,.7),(.7,1)) if ((f>=a)&(f<b)).sum()>15))
d['T']=d.hs+d.as_; d['mu']=d.ra+d.rh; d['mar']=d.hs-d.as_
def bets(l,e,win,price,s,push=None):
    ok=np.isfinite(price)&e; 
    if ok.sum()<40: print(f'   {l} n{ok.sum()}'); return
    v=np.where(win[ok],pay(price[ok]),-1.); v=np.where(push[ok],0,v) if push is not None else v; print(f'   {l:40s} n{ok.sum()} hit {win[ok].mean()*100:.1f} need {im(price[ok]).mean()*100:.1f} roi {v.mean()*100:+.1f} t{v.mean()/v.std()*len(v)**.5:+.1f}',{int(k):(round(v[s[ok]==k].mean()*100),int((s[ok]==k).sum())) for k in np.unique(s[ok])})
if __name__=='__main__':
    for nm,tc,pc,o,u in(('CLOSE','ct','poc','co','cu'),('OPEN','ot','poo','oo','ou')):
        q=d[d[tc].notna()&d[pc].notna()&(d['T']!=d[tc])].copy(); q['y']=(q['T']>q[tc])*1.; q['m']=im(q[o])/(im(q[o])+im(q[u])); q['m']=q.m.fillna(.5).clip(.3,.7); print(nm); 
        for te in((2025,2026) if nm=='CLOSE' else (2025,2026)):
            tr,t=q[q.s<te],q[q.s==te]; print(te); cal('site now',t[pc],t.y); w=fit(np.c_[np.ones(len(tr)),lg(tr[pc])],tr.y.values); cal(f'shrunk only {w.round(2)}',sig(np.c_[np.ones(len(t)),lg(t[pc])]@w),t.y); w=fit(np.c_[np.ones(len(tr)),lg(tr.m),lg(tr[pc])],tr.y.values); p=sig(np.c_[np.ones(len(t)),lg(t.m),lg(t[pc])]@w); cal(f'with market price {w.round(2)}',p,t.y); cal('market price',t.m,t.y)
    print('RUN LINE'); q=d[d.csh.notna()&d.csa.notna()&d.cs.abs().eq(1.5)].copy(); q['p']=np.where(q.cs<0,q.hm15,q.hp15); q['y']=(q.mar+q.cs>0)*1.; q['m']=im(q.csh)/(im(q.csh)+im(q.csa))
    for te in(2025,2026):
        tr,t=q[q.s<te],q[q.s==te]; print(te); cal('site now',t.p,t.y); w=fit(np.c_[np.ones(len(tr)),lg(tr.p)],tr.y.values); cal(f'shrunk {w.round(2)}',sig(np.c_[np.ones(len(t)),lg(t.p)]@w),t.y); w=fit(np.c_[np.ones(len(tr)),lg(tr.m),lg(tr.p)],tr.y.values); cal(f'with market {w.round(2)}',sig(np.c_[np.ones(len(t)),lg(t.m),lg(t.p)]@w),t.y); cal('market',t.m,t.y)
    print('ML'); q=d[d.cmh.notna()&d.cma.notna()].copy(); q['y']=(q.mar>0)*1.; q['m']=im(q.cmh)/(im(q.cmh)+im(q.cma))
    for te in(2025,2026):
        tr,t=q[q.s<te],q[q.s==te]; print(te); cal('site now',t.pH,t.y); w=fit(np.c_[np.ones(len(tr)),lg(tr.m),lg(tr.pH)],tr.y.values); cal(f'with market {w.round(2)}',sig(np.c_[np.ones(len(t)),lg(t.m),lg(t.pH)]@w),t.y); cal('market',t.m,t.y)
    print('EXISTING STAR (no weather here): under at open')
    q=d[d.ot.notna()]; T=q['T'].values; s=q.s.values
    for e in(.05,.08,.12): bets(f'under open, model {e}+',(1-q.poo.values-.5>e),T<q.ot.values,q.ou.fillna(-110).values,s,T==q.ot.values)
    for e in(.05,.08,.12): bets(f'over open, model {e}+',(q.poo.values-.5>e),T>q.ot.values,q.oo.fillna(-110).values,s,T==q.ot.values)
    bets('blind under open',np.ones(len(q),bool),T<q.ot.values,q.ou.fillna(-110).values,s,T==q.ot.values)
    for e in(.03,.05,.08): 
        pm=im(q.omh)/(im(q.omh)+im(q.oma)); bets(f'home ML open {e}+',(q.pH-im(q.omh)>e).values,(q.mar>0).values,q.omh.values,s); bets(f'away ML open {e}+',(1-q.pH-im(q.oma)>e).values,(q.mar<0).values,q.oma.values,s)
    d.to_pickle('G.pkl')
