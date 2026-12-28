from dev2 import *
from scipy.stats import norm
F=SETS['mkt,wx,v3']
# weather effect in the ratings = coefficients per day are inside mk_w; rebuild it from a fixed regression so it can be recomputed with a noisy forecast
W=['tc','wo','wi','wx','wwo','wwi']; k=g.mk_w.notna(); A=g.loc[k&(g.season>=2019)&(g.season<=2025)]; b=np.linalg.lstsq(A[W].values,A.mk_w.values,rcond=None)[0]; print('weather weights per side',dict(zip(W,b.round(3))),'fit',np.corrcoef(A[W].values@b,A.mk_w)[0,1].round(3))
DIR=['tocf','torf','rtol','fromlf','fromcf','fromrf','ltor','tolf']  # around the compass
def noisy(d,ts,ws_sd,ang,seed):
    r=np.random.default_rng(seed); d=d.copy(); dome=d.dome==1; t=np.where(dome,0,d.tc+r.normal(0,ts,len(d))/10); sp=np.where(dome,0,np.clip(d.windspeed.clip(lower=0).fillna(0)+r.normal(0,ws_sd,len(d)),0,30))
    ix=d.winddir.map({x:i for i,x in enumerate(DIR)}); u=ix.isna(); ix=np.where(u,r.integers(0,8,len(d)),ix.fillna(0)); ix=(np.round((ix*45+r.normal(0,ang,len(d)))/45).astype(int))%8; nm=np.array(DIR)[ix]
    o=np.select([nm=='tocf',np.isin(nm,['tolf','torf'])],[1,.8],0)*sp/10; i=np.select([nm=='fromcf',np.isin(nm,['fromlf','fromrf'])],[1,.8],0)*sp/10; x=np.where(np.isin(nm,['ltor','rtol']),sp,0)/10; wr=(d.park=='CHI11')
    n=pd.DataFrame(dict(tc=t,wo=o,wi=i,wx=x,wwo=o*wr,wwi=i*wr),index=d.index); return n
# v3's own weather part (GLM log-rate) approximated by its regression on the same terms
B2=np.linalg.lstsq(np.c_[A[W].values,A.mk0,A.pf,np.ones(len(A))],(A.m_v3).fillna(A.m_v3.mean()).values,rcond=None)[0][:6]
def run(bk,ts,ws_sd,ang,seeds,ths=(.02,.04,.06)):
    d=prep(bk,range(2021,2026)); R={t:[] for t in ths}
    for s in seeds:
        n=noisy(d,ts,ws_sd,ang,s) if ts else d[W]; e=d.copy(); dw=(n.values-d[W].values); e['wxm']=2*(n.values@b); e['m_v3']=d.m_v3+dw@B2; p=loso(e,F)
        for t in ths: u,ss,m,o=grade(e,p,t); R[t].append((len(u),u.sum(),[u[ss==y].sum() for y in range(2021,2026)]))
    for t in ths: a=R[t]; print(f'  {bk} EV>{t}: {np.mean([x[0] for x in a]):.0f} bets {np.mean([x[1] for x in a]):+.0f}u {100*sum(x[1] for x in a)/sum(x[0] for x in a):+.1f}% by season',np.mean([x[2] for x in a],0).round(0))
for lab,q in(('recorded weather',(0,0,0)),('good forecast: 2.5F, 3 mph, 25 deg',(2.5,3,25)),('typical day-ahead: 4F, 4.5 mph, 45 deg',(4,4.5,45)),('poor: 6F, 6 mph, 70 deg',(6,6,70))):
    print(lab); [run(bk,*q,range(1 if not q[0] else 6)) for bk in('dk','fd')]
d=prep('dk',range(2021,2026)); p=loso(d,F); u,s,m,o=grade(d,p,.04); z=d[m].copy(); z['u']=u; z['o']=o[m]; z['mo']=z.date.dt.month.clip(4,9)
def tab(c): 
    a=z.groupby(c,observed=True).u.agg(['size','sum','mean']); a['mean']=(a['mean']*100).round(1); a['sum']=a['sum'].round(1); pos=z.groupby([c,'season'],observed=True).u.sum().unstack().gt(0).sum(1); a['up5']=pos; print(a.to_string())
tab('mo'); tab('o'); tab(pd.cut(z.L,[0,7.4,8,8.6,9.1,20])); tab(z.dome.map({0:'outdoor',1:'roof'})); tab(np.where(z.park=='CHI11','Wrigley','other')); tab(pd.cut(z.tc*10+72,[-99,55,65,75,85,130])); tab(np.where(z.starttime.astype(str).str.contains('PM')&~z.night,'day','night'))
r=np.random.default_rng(1); print('95%',np.percentile([r.choice(u,len(u)).mean() for _ in range(3000)],[2.5,97.5]).round(3))
