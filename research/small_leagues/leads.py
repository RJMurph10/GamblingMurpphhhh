import pandas as pd,numpy as np
rng=np.random.default_rng(3); ci=lambda u:'[%.0f, %.0f]'%tuple(100*np.percentile([rng.choice(u,len(u)).mean() for _ in range(4000)],[2.5,97.5]))
d=pd.read_pickle('/home/claude/rs/sm_UFL.pkl'); d=d.dropna(subset=['sp','mlh','mla']); d=d[d.sp!=0]; print(len(d),d.groupby('season').size().to_dict())
dog=np.where(d.sp>0,1,-1); r=dog*(d.M+d.sp); u=pd.Series(np.where(r>0,.909,np.where(r<0,-1,0)),index=d.index)
w=dog*d.M>0; o=np.where(d.sp>0,d.mlh,d.mla); m=pd.Series(np.where(w,o-1,-1),index=d.index)
for n,x in(('all dogs spread',u),('all dogs ML real price',m),('road dogs spread',u[d.sp<0]),('home dogs spread',u[d.sp>0])): print(n,(x>0).sum(),(x<0).sum(),round(x.sum(),1),round(100*x.mean(),1),ci(x.values),x.groupby(d.season).agg(['size','sum']).round(1).T.to_dict())
from scipy.stats import norm
for n in('EuroLeague','KBO'):
    d=pd.read_pickle(f'/home/claude/rs/sm_{n}.pkl')
    if n=='KBO':
        s=(d.dt_m+d.dt_s)/2; 
        for th in(.9,1.0,1.2,1.4,1.6):
            q=d[s.abs()>th]; sg=np.sign(s[q.index]); res=sg*(q['T']-q.tot); p=(1/q.ov)/(1/q.ov+1/q.un); p=np.where(sg>0,p,1-p); x=np.where(res>0,1/(p*1.0476)-1,np.where(res<0,-1,0)); act=np.where(res>0,np.where(sg>0,q.ov,q.un)-1,np.where(res<0,-1,0)); print(n,th,(x>0).sum(),(x<0).sum(),round(x.sum(),1),round(100*x.mean(),1),ci(x),'actual Korean price',round(100*act.mean(),1),'over',(sg>0).sum(),x[(sg>0).values].sum().round(1),'under',(sg<0).sum(),x[(sg<0).values].sum().round(1))
    else:
        s=(d.dm_m+d.dm_s)/2
        for th in(2,2.8,3.5,4,4.6,5.5):
            q=d[(s.abs()>th)&d.sph.notna()]; sg=np.sign(s[q.index]); res=sg*(q.M+q.sp); x=np.where(res>0,.909,np.where(res<0,-1,0)); print(n,th,(x>0).sum(),(x<0).sum(),round(x.sum(),1),round(100*x.mean(),1),ci(x))
