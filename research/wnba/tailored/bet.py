import pandas as pd,numpy as np
from scipy.stats import nbinom
from scipy.optimize import minimize
import unicodedata,re
nm=lambda s:re.sub(r'\b(jr|sr|ii|iii|iv)\b|[^a-z ]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()).strip()
M=pd.read_pickle('M.pkl'); M['k']=M.pl.map(nm)
b=pd.read_pickle('/home/claude/multi/nba.pkl'); b=b[b.mkt=='Rebounds'].copy(); b['k']=b.pl.map(nm)
b=b.drop_duplicates(['gid','k','side']); print('lines',len(b)//2)
w=b.pivot(index=['gid','k'],columns='side',values=['pr','w','p']).dropna(); w.columns=[f'{a}_{c}' for a,c in w.columns]; w=w.reset_index().merge(b.drop_duplicates(['gid','k'])[['gid','k','s','date','line','act','proj']],on=['gid','k']).merge(M.drop(columns=['pl']),on=['gid','k'])
print('matched',len(w)); imp=lambda a:np.where(a<0,-a/(100-a),100/(100+a))
for c in w.columns:
    if c[:3] in('pr_',) or c[:2] in('w_','p_'): w[c]=w[c].astype(float)
po,pu=imp(w.pr_over),imp(w.pr_under); w['mk']=pu/(po+pu); w['y']=(w.act<w.line).astype(float); w['beu']=pu; w['beo']=po
w=w[(w.pr_under.between(-180,170))&(w.pr_over.between(-180,170))&(w.act!=w.line)]
lg=lambda p:np.log(p/(1-p))
def pun(mu,line,ms,em):
    mu=np.maximum(mu,.2); v=mu+.06*mu**2+(mu*ms/np.maximum(em,5))**2*.5; r=mu**2/(v-mu); return nbinom.cdf(np.floor(line),r,r/(r+mu)).clip(.02,.98)
S=['2022-23','2023-24','2024-25','2025-26','2026-27']
for k in('full','noz','nomatch','simple','avg'): w['q_'+k]=pun(w[k],w.line,w.ms,w.em)
def fit(X,y):
    X=np.c_[np.ones(len(X)),X]; f=lambda t:np.logaddexp(0,X@t).sum()-(y*(X@t)).sum(); g=lambda t:X.T@(1/(1+np.exp(-X@t))-y); return minimize(f,np.zeros(X.shape[1]),jac=g).x
ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean()
sig=lambda z:1/(1+np.exp(-z))
print(w.groupby('s').size().to_dict())
def rep(l,x,sd):
    if len(x)<30: print(f'{l:46s} n{len(x)}'); return
    p=x['p_'+sd]; a=p.groupby(x.gid).agg(['sum','size']); m=p.mean(); se=np.sqrt(((a['sum']-m*a['size'])**2).sum())/len(x)
    print(f"{l:46s} n{len(x):5d} hit {x['w_'+sd].mean()*100:.1f} need {x['be'+sd[0]].mean()*100:.1f} roi {m*100:+.1f} t{m/se:+.1f} u{p.sum():+.0f} | "+' '.join(f'{y.p.mean()*100:+.0f}({len(y)})' for s,y in x.assign(p=p).groupby('s')))
for k in('full','noz','nomatch','simple','avg'):
    w['f_'+k]=np.nan
    for i,s in enumerate(S[1:],1):
        tr=w[w.s.isin(S[:i])]; te=w.s==s; t=fit(np.c_[lg(tr.mk),lg(tr['q_'+k])],tr.y.values); w.loc[te,'f_'+k]=sig(np.c_[np.ones(te.sum()),lg(w[te].mk),lg(w[te]['q_'+k])]@t)
    z=w[w['f_'+k].notna()]; print(k,'last fit weights const/market/model',t.round(2),'log loss model alone',round(ll(z['q_'+k],z.y),4),'market',round(ll(z.mk,z.y),4),'blend',round(ll(z['f_'+k],z.y),4))
    for e in(.0,.02,.04,.06): rep(f'  under edge>{e}',z[z['f_'+k]-z.beu>e],'under'); 
    for e in(.0,.02): rep(f'  over  edge>{e}',z[(1-z['f_'+k])-z.beo>e],'over')
t=w[w.s!='2022-23']; print('mean y',t.y.mean(),'mk',t.mk.mean(),'qfull',t.q_full.mean()); w.to_pickle('w.pkl')
