import numpy as np,pandas as pd,warnings; warnings.filterwarnings('ignore')
d=pd.read_pickle('/home/claude/rs/ten.pkl').reset_index(drop=True); d['day']=d.dt.dt.normalize()
sur=d.surf.fillna('x').astype(str); print(sur.value_counts().to_dict())
lg=lambda p:np.log(p/(1-p))
okc=d.mc.between(1.0,1.14)&d.pc.between(.01,.99); oko=d.mo.between(1.0,1.14)&d.po.between(.01,.99)
C=np.where(okc,lg(d.pc.clip(.01,.99)),np.nan); Cu=np.where(np.isnan(C)&oko,lg(d.po.clip(.01,.99)),C)
from collections import defaultdict
def run(kM,kE,sw=.5):
    M={};MS={};E={};ES={};N=defaultdict(int);L={};
    out=np.full((len(d),6),np.nan); i1=d.i1.values;i2=d.i2.values;y=d.y.values;s=sur.values;dd=d.day.values.astype('datetime64[D]').astype(int)
    i=0;n=len(d)
    while i<n:
        j=i
        while j<n and dd[j]==dd[i]: j+=1
        up=[]
        for k in range(i,j):
            a,b,t=i1[k],i2[k],s[k]; ma=M.get(a,0)+sw*MS.get((a,t),0);mb=M.get(b,0)+sw*MS.get((b,t),0); ea=E.get(a,0)+sw*ES.get((a,t),0);eb=E.get(b,0)+sw*ES.get((b,t),0)
            out[k]=ma-mb,ea-eb,N[a],N[b],dd[k]-L.get(a,-999),dd[k]-L.get(b,-999); up.append((a,b,t,ma-mb,ea-eb,k))
        for a,b,t,dm,de,k in up:
            c=Cu[k]
            if c==c:
                for z,sg in((a,1),(b,-1)):
                    q=max(kM,1/(N[z]+1.5)) ; g=sg*q*(c-dm)
                    M[z]=M.get(z,0)+g*.85; MS[z,t]=MS.get((z,t),0)+g*.4
            # result elo seeded from market when new
            p=1/(1+np.exp(-de))
            for z,sg in((a,1),(b,-1)):
                q=max(kE,.9/(1+N[z]/4)); g=sg*q*(y[k]-p); E[z]=E.get(z,0)+g*.8; ES[z,t]=ES.get((z,t),0)+g*.5; N[z]+=1; L[z]=dd[k]
        i=j
    return out
R=run(.12,.10); d[['mk','el','n1','n2','r1','r2']]=R; d.to_pickle('/home/claude/rs/ten2.pkl')
import statsmodels.api as sm
d['lo']=lg(d.po.clip(.01,.99)); d['lc']=lg(d.pc.clip(.01,.99))
v=d[oko&(d.n1>=10)&(d.n2>=10)&(d.dt>='2022-01-01')].copy(); v['yr']=v.dt.dt.year
top=['Main tour','Masters','Grand Chelem']; v['lev']=np.where(v.cat.isin(top),'Tour',np.where(v.cat=='Challenger','Chal',np.where(v.cat=='ITF','ITF','Cup')))
for (l,t),g in v[v.lev!='Cup'].groupby(['lev','tour']):
    X=np.c_[g.lo,g.mk-g.lo,g.el-g.lo]; r=sm.Logit(g.y,X).fit(disp=0); print(l,t,len(g),'coefs open %.3f mk %.3f(z%.1f) elo %.3f(z%.1f)'%(r.params.iloc[0],r.params.iloc[1],r.tvalues.iloc[1],r.params.iloc[2],r.tvalues.iloc[2]),'corr move',np.corrcoef((g.mk-g.lo)[g.mc.notna()],(g.lc-g.lo)[g.mc.notna()])[0,1].round(3))
def show(b,t):
    if not len(b): return
    g=b.groupby('yr').u.agg(['size','sum']); print(f'{t:30s} n={len(b):5d} {(b.u>0).sum()}-{(b.u<0).sum()} {b.u.sum():+7.1f}u {100*b.u.mean():+5.1f}% |',' '.join(f'{s}:{int(r["size"])},{r["sum"]:+.0f}' for s,r in g.iterrows()))
# walk-forward EV: coefs from other years before
B=[]
for (l,t),g in v[v.lev!='Cup'].groupby(['lev','tour']):
    for yr in range(2023,2027):
        tr=g[g.yr<yr]; te=g[g.yr==yr]
        if len(tr)<800 or not len(te): continue
        r=sm.Logit(tr.y,np.c_[tr.lo,tr.mk-tr.lo,tr.el-tr.lo]).fit(disp=0); p=r.predict(np.c_[te.lo,te.mk-te.lo,te.el-te.lo])
        for o,c,pp,w in((te.o1,te.c1,p,te.y),(te.o2,te.c2,1-p,1-te.y)): B.append(pd.DataFrame(dict(yr=yr,lev=l,tour=t,surf=te.surf,o=o,c=c,ev=pp*o-1,u=np.where(w==1,o-1,-1),uc=np.where(w==1,c-1,-1))))
B=pd.concat(B); B.to_pickle('/home/claude/rs/ten_b.pkl')
for (l,t),g in B.groupby(['lev','tour']):
    for e in(-1,0,.02,.04,.07): show(g[g.ev>e],f'{l} {t} open ev>{e}')
q=B[B.ev>.02]; q=q[q.c.notna()]; print('same bets at last price',q.uc.sum().round(1),(100*q.uc.mean()).round(1),'at open',(100*q.u.mean()).round(1),'beat close',(q.o>q.c).mean())
# price bands / situational at open & close
A=[]
for o,c,w,r,ro in((v.o1,v.c1,v.y,v.r1,v.r2),(v.o2,v.c2,1-v.y,v.r2,v.r1)): A.append(pd.DataFrame(dict(yr=v.yr,lev=v.lev,tour=v.tour,o=o,c=c,u=np.where(w==1,o-1,-1),r=r,ro=ro)))
A=pd.concat(A)
for l in('Tour','Chal','ITF'):
    for lo,hi in((1,1.2),(1.2,1.5),(1.5,2),(2,3),(3,6),(6,50)): show(A[(A.lev==l)&A.o.between(lo,hi)],f'{l} price {lo}-{hi}')
    show(A[(A.lev==l)&(A.r>30)&(A.ro<=10)],f'{l} off 30+ days'); show(A[(A.lev==l)&(A.r<=10)&(A.ro>30)],f'{l} vs 30+ days off')
