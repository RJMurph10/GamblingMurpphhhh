import pandas as pd,numpy as np
from sklearn.linear_model import RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from scipy.stats import norm
from scipy.optimize import minimize
x=pd.read_pickle('x.pkl').merge(pd.read_pickle('rapm.pkl'),on='gid'); x=x.sort_values('date').reset_index(drop=True)
last={}; b=[]
for r in x.itertuples():
    dt=pd.Timestamp(r.date); f=lambda t:min((dt-last[t]).total_seconds()/86400,5) if t in last else 5; h,a=f(r.h),f(r.a); b.append((h<1.5,a<1.5,min(h,3)-min(a,3))); last[r.h]=last[r.a]=dt
x[['hb','ab','rd']]=np.array(b,float); S=['2022-23','2023-24','2024-25','2025-26','2026-27']; im=lambda p:np.where(p<0,-p/(100-p),100/(100+p)); pay=lambda p:np.where(p<0,100/-p,p/100); ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean(); lg=lambda p:np.log(p/(1-p)); sig=lambda z:1/(1+np.exp(-z))
kn=[c for c in x if c.startswith('knows_')]; us=[c for c in x if c.startswith('usual_')]
def fit(X,y):
    X=np.c_[np.ones(len(X)),X]; return minimize(lambda t:np.logaddexp(0,X@t).sum()-(y*(X@t)).sum(),np.zeros(X.shape[1]),jac=lambda t:X.T@(sig(X@t)-y)).x
sets={'app only':['am'],'app + rest':['am','hb','ab','rd'],'usual players':['am','hb','ab','rd']+us,'knows who plays':['am','hb','ab','rd']+kn}
for n,c in sets.items():
    x['m_'+n]=np.nan; x['p_'+n]=np.nan
    for i,s in enumerate(S[1:],1):
        tr=x.s.isin(S[:i]); te=x.s==s; m=make_pipeline(StandardScaler(),RidgeCV(np.logspace(0,4,20))).fit(x[tr][c],x.m[tr]); sd=(x.m[tr]-m.predict(x[tr][c])).std(); x.loc[te,'m_'+n]=m.predict(x[te][c]); x.loc[te,'p_'+n]=norm.cdf(x.loc[te,'m_'+n]/sd)
t=x[x.s!='2022-23']; y=t.y
print(len(t)); 
def row(l,p,m=None): print(f'{l:26s} winner% {((p>.5)==y).mean()*100:.1f} logloss {ll(p,y):.4f} MAE {(t.m-m).abs().mean():.2f} |',' '.join(f'{ll(p[t.s==s],y[t.s==s]):.4f}' for s in S[1:]))
row('app as is',t.ap,t.am)
for n in sets: row(n,t['p_'+n],t['m_'+n])
q=t.po.fillna(t.pc); row('sportsbook open',q,-t.os.fillna(t.cs)); row('sportsbook close',t.pc,-t.cs)
print('\nblend with market, weights fitted on earlier test seasons; betting')
def bets(l,p,k,e0,q):
    eH=p-im(q[k+'mh']); eA=(1-p)-im(q[k+'ma']); H=(eH>e0).values; A=(eA>e0).values; v=pd.concat([pd.Series(np.where(q.y==1,pay(q[k+'mh']),-1.)[H],index=q.s[H]),pd.Series(np.where(q.y==0,pay(q[k+'ma']),-1.)[A],index=q.s[A])])
    if len(v)>20: print(f'   {l} edge>{e0} n{len(v)} roi {v.mean()*100:+.1f} t{v.mean()/v.std()*len(v)**.5:+.1f}',{s:(round(g.mean()*100,1),len(g)) for s,g in v.groupby(level=0)})
for n in('app only','usual players','knows who plays'):
    for k in'oc':
        u=t[t['p'+k].notna()&t[k+'mh'].notna()&t['p'+k].between(.01,.99)].copy(); u['f']=np.nan
        for i,s in enumerate(S[2:],2):
            tr=u.s.isin(S[1:i]); te=u.s==s; th=fit(np.c_[lg(u['p'+k][tr]),lg(u['p_'+n][tr].clip(.01,.99))],u.y[tr].values); u.loc[te,'f']=sig(np.c_[np.ones(te.sum()),lg(u['p'+k][te]),lg(u['p_'+n][te].clip(.01,.99))]@th)
        z=u[u.f.notna()]; print(n,'vs','OPEN' if k=='o' else 'CLOSE','weights',th.round(2),'market',round(ll(z['p'+k],z.y),4),'blend',round(ll(z.f,z.y),4))
        for e in(0,.02,.04): bets('blend ML',z.f,k,e,z)
        bets('model alone ML',u['p_'+n],k,.05,u)
print('\nspreads: model margin vs line')
for n in('app only','usual players','knows who plays'):
    for k,c in(('open','os'),('close','cs')):
        for e in(1,2,3,5):
            v=t[t[c].notna()]; ed=v['m_'+n]+v[c]; r=v.m+v[c]; g=(ed.abs()>=e)&(r!=0); w=(np.sign(ed)==np.sign(r))[g]; print(f'{n:16s} {k} {e}+ n{g.sum()} hit {w.mean()*100:.1f} roi {(w.mean()*210/110-1)*100:+.1f}',{s:round(z.mean()*100,1) for s,z in w.groupby(v.s[g])})
g=t[t.gid.isin([])]; x.to_pickle('xw.pkl')
