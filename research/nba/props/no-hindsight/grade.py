import pandas as pd,numpy as np
from scipy.stats import nbinom; from scipy.optimize import minimize
imp=lambda a:np.where(a<0,-a/(100-a),100/(100+a)); pay=lambda a:np.where(a<0,100/-a,a/100); lg=lambda p:np.log(p/(1-p)); sig=lambda z:1/(1+np.exp(-z))
ll=lambda p,y:-np.mean(y*np.log(p)+(1-y)*np.log(1-p))
def nbq(mu,line,al,cv): mu=np.maximum(mu,.05); v=mu+al*mu**2+.5*(mu*cv)**2+1e-6; r=mu**2/(v-mu); return nbinom.cdf(np.floor(line),r,r/(r+mu)).clip(.005,.995)
def fit(X,y):
    X=np.c_[np.ones(len(X)),X]; f=lambda t:(np.logaddexp(0,X@t)-y*(X@t)).sum()+2*(t[1]-.8)**2; g=lambda t:X.T@(sig(X@t)-y)+np.array([0,4*(t[1]-.8),0]); return minimize(f,np.array([0,.8,.2]),jac=g).x
ORD=['2022-23','2023-24','2024-25','2025-26','2026-27']
def table(LN,N,mk):
    w=LN[LN.mkt==mk].merge(N[['gid','aid','em','ms','mh','k','n_'+mk,'a_'+mk,'outm','posn','spr']],on=['gid','aid']).rename(columns={'n_'+mk:'proj','a_'+mk:'act'}); w=w[(w.act!=w.line)&w.o.between(-180,160)&w.u.between(-180,160)].copy()
    po,pu=imp(w.o),imp(w.u); w['beo'],w['beu']=po,pu; w=w[(po+pu)>1.0]; w['q']=w.beu/(w.beu+w.beo); w['y']=(w.act<w.line)*1.; w['cv']=.8*w.ms/w.em; return w
def weights(tr):
    al=min((0,.02,.05,.1,.15,.2,.3),key=lambda a:ll(nbq(tr.proj,tr.line,a,tr.cv),tr.y)); return al,fit(np.c_[lg(tr.q),lg(nbq(tr.proj,tr.line,al,tr.cv))],tr.y.values)
def chance(w,al,t): return sig(np.c_[np.ones(len(w)),lg(w.q),lg(nbq(w.proj,w.line,al,w.cv))]@t)
def bets(w,f):
    w=w.assign(f=f); a=w.assign(side='under',e=f-w.beu,p=np.where(w.y==1,pay(w.u),-1),win=w.y,be=w.beu); b=w.assign(side='over',e=1-f-w.beo,p=np.where(w.y==0,pay(w.o),-1),win=1-w.y,be=w.beo); return pd.concat([a,b])
def rep(l,x):
    if len(x)<30: print(f'{l:46s} n{len(x)}'); return
    a=x.p.groupby(x.gid).agg(['sum','size']); m=x.p.mean(); se=np.sqrt(((a['sum']-m*a['size'])**2).sum())/len(x)
    print(f"{l:46s} n{len(x):5d} hit {x.win.mean()*100:.1f} need {x.be.mean()*100:.1f} roi {m*100:+.1f} t{m/se:+.1f} u{x.p.sum():+.0f} | "+' '.join(f'{s[2:]}:{y.p.mean()*100:+.0f}%/{y.p.sum():+.0f}u({len(y)})' for s,y in x.groupby('s')))
def walk(LN,N,mks,tests=('2024-25','2025-26','2026-27'),N27=None,LN27=None,v=1):
    """Blend fitted on earlier seasons, graded on the next. N27/LN27 replace this season's features and lines."""
    out=[]
    for mk in mks:
        w=table(LN,N,mk); w['mkt']=mk
        for s in tests:
            tr=w[w.s.isin(ORD[:ORD.index(s)])]
            if len(tr)<800: continue
            al,t=weights(tr); te=table(LN27,N27,mk).assign(mkt=mk) if s=='2026-27' and N27 is not None else w[w.s==s]
            if len(te): out.append(bets(te,chance(te,al,t)))
    return pd.concat(out)
def one(x,t=.01): return x[x.e>t].sort_values('e',ascending=False).drop_duplicates(['gid','aid'])
def tiers(l,x):
    o=one(x); print(l)
    for a,b in((.05,1),(.03,.05),(.01,.03),(.01,1)): rep(f'   edge {a}-{b}',o[(o.e>a)&(o.e<=b)])
CARD=['Points','3-pointers','Rebounds','Assists','Pts+Reb','Pts+Ast','Pts+Reb+Ast','Reb+Ast']
def site():
    """The site's saved lines (openers) in the same shape."""
    b=pd.read_pickle('/home/claude/multi/nba.pkl'); b['gid']=b.gid.astype(str); return b.drop_duplicates(['gid','pl','mkt'])
