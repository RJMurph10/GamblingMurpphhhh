import numpy as np,pandas as pd,contextlib,io
src=open('/home/claude/rs/ufc_bet.py').read()
with contextlib.redirect_stdout(io.StringIO()): exec(src)
rng=np.random.default_rng(1)
Z['gap']=Z.age2-Z.age
def ci(u): 
    b=[rng.choice(u,len(u)).mean() for _ in range(4000)]; return '[%.1f, %.1f]'%tuple(100*np.percentile(b,[2.5,97.5]))
for g in(3,4,5,6,7,8,9,10,12): q=Z[c&(Z.gap>=g)]; show(q,f'close gap {g}+'); print('     95%',ci(q.u.values))
for a,b_ in((0,2),(2,4),(4,6),(6,8),(8,10),(10,30)): show(Z[c&Z.gap.between(a,b_,inclusive='left')],f'gap {a}-{b_}')
print('opener (ESPN BET/DK)')
for g in(5,6,7,8,9,10): q=Z[Z.op.notna()&(Z.gap>=g)].copy(); q['u']=q.uo; show(q,f'open gap {g}+'); print('     95%',ci(q.u.values))
q=Z[c&(Z.gap>=8)&(Z.yr>=2023)&Z.op.notna()].copy(); show(q,'same fights at close'); print('opener better than close',(q.op>q.o).mean(),'worse',(q.op<q.o).mean())
G=Z[c&(Z.gap>=8)]
for n_,v in {'older 35+':G.age2>=35,'older <35':G.age2<35,'older 38+':G.age2>=38,'self<28':G.age<28,'self 28-32':G.age.between(28,32),'self 32+':G.age>32,'fav<=1.25':G.o<1.25,'1.25-1.6':G.o.between(1.25,1.6),'1.6-2.2':G.o.between(1.6,2.2),'2.2+':G.o>2.2,'heavy LH':G.wc.str.contains('Heavy'),'light':~G.wc.str.contains('Heavy|Middle|Welter'),'mid/welter':G.wc.str.contains('Middle|Welter'),'women':G.wom,'red':G.red==1,'blue':G.red==0,'opp off loss':G.lw2==0,'opp off win':G.lw2==1,'self debut':G.n==0,'self 1+':G.n>=1,'reach better':G.reach>=G.reach2,'reach worse':G.reach<G.reach2,'5rd':G.rds==5}.items(): show(G[v],'  '+n_)
# implied vs actual
s=G.dropna(subset=['o']); pr=np.where(G.index.isin(f.index),0,0)
P=pd.concat([pd.Series(f.p.values,index=f.index),pd.Series(1-f.p.values,index=f.index)]); 
A=f[f.p.notna()&(f.yr>=2010)]; gap=(A.age_b-A.age_a); yy=np.where(gap>=8,A.y,np.where(gap<=-8,1-A.y,np.nan)); pp=np.where(gap>=8,A.p,np.where(gap<=-8,1-A.p,np.nan)); k=~np.isnan(yy); print('no-vig chance %.3f won %.3f n=%d z=%.2f'%(pp[k].mean(),yy[k].mean(),k.sum(),(yy[k]-pp[k]).sum()/np.sqrt((pp[k]*(1-pp[k])).sum())))
# simulated world where prices are right: how often would any of the 28 spots reach this
base=Z[c].reset_index(drop=True); 
A=A.reset_index(drop=True); masks={}
import itertools
ZA=Z[c].copy(); ZA['fid']=ZA.index; ZA['side']=np.r_[np.zeros(len(ZA)//2),np.ones(len(ZA)-len(ZA)//2)]
pside=np.where(ZA.side==0,f.p.reindex(ZA.fid).values,1-f.p.reindex(ZA.fid).values)
ms=[(k_,v_[c].values) for k_,v_ in T.items() if k_!='all']; fid=ZA.fid.values; o=ZA.o.values; yr_=ZA.yr.values
obs=ZA.u.values[dict(ms)['8+ yrs younger']].mean(); cnt=0;N=1500; mx=[]
ids,inv=np.unique(fid,return_inverse=True); 
for _ in range(N):
    r=rng.random(len(ids))[inv]; w=np.where(ZA.side.values==0,r<pside,r>=1-pside); u=np.where(w,o-1,-1)
    best=-9
    for k_,m_ in ms:
        x_=u[m_]
        if len(x_)>=300: best=max(best,x_.mean()/ (x_.std()/np.sqrt(len(x_))))
    mx.append(best)
x_=ZA.u.values[dict(ms)['8+ yrs younger']]; t_=x_.mean()/(x_.std()/np.sqrt(len(x_))); print('t obs',t_,'share of fair-price worlds with any spot this good',np.mean(np.array(mx)>=t_))
# upcoming check: dates of last
print(f.dt.max(), 'priced 2026',f[(f.yr==2026)&f.p.notna()].dt.max())
