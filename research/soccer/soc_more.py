import numpy as np,pandas as pd,importlib.util,sys,io,contextlib,warnings; warnings.filterwarnings('ignore')
src=open('/home/claude/rs/soc_bet.py').read().split("for mode in('fixed'")[0]
with contextlib.redirect_stdout(io.StringIO()): exec(src)
dk=F['tot'][:,0]; dg=F['tot'][:,1]
def bets(sig,th,extra=None,close=False):
    r=[]
    for i in np.where(np.abs(sig)>th)[0]:
        if extra is not None and not extra[i]: continue
        o=sig[i]>0; l,p=(O['ctot'][i],O['cov' if o else 'cun'][i]) if close else (O['otot'][i],O['oov' if o else 'oun'][i])
        if not(l==l and p==p): continue
        r.append((x.season[i],x.lg[i],'over' if o else 'under',settle(x['T'][i] if o else -x['T'][i],l if o else -l,p),p,i))
    return pd.DataFrame(r,columns=['s','lg','side','u','p','i'])
for th in(.35,.4,.45,.5,.6):
    show(bets(dk,th),f'open {th}'); show(bets(dk,th,close=True),f'  same at close {th}'); show(bets(dk,th,np.sign(dg)==np.sign(dk)),f'  goals agree {th}')
b=bets(dk,.4); print(b.groupby('side').u.agg(['size','sum','mean'])); print(b.groupby('lg').u.agg(['size','sum','mean'])); print(b.groupby(pd.cut(b.p,[1,1.6,1.8,2,2.3,9])).u.agg(['size','sum','mean'])); print(b.groupby(x.dt.iloc[b.i].dt.month.values).u.agg(['size','sum']))
b['bk']=x.bk.iloc[b.i].values; print(b.groupby('bk').u.agg(['size','sum','mean']))
mv=(x.mh+x.ma-x.ot).values[b.i]*np.where(b.side=='over',1,-1); print('moved toward',(mv>.05).mean(),'away',(mv<-.05).mean())
print('boot 95%',np.percentile([b.u.sample(frac=1,replace=True).mean() for _ in range(3000)],[2.5,50,97.5]))
# closing-line situations, all seasons, consensus-ish Bet365 price
e=d[d.b_h.notna()&d.b_d.notna()&d.b_a.notna()].copy(); e['D']=e.hs-e.as_
last={};R=np.full((len(e),2),np.nan)
for k,(h,a,t) in enumerate(zip(e.home,e.away,e.day)):
    for j,z_ in enumerate((h,a)):
        if z_ in last: R[k,j]=t-last[z_]
        last[z_]=t
e['rh'],e['ra']=R.T
def s1(mask,side,t):
    y=e[mask]; pr=y[{'H':'b_h','D':'b_d','A':'b_a'}[side]]; w={'H':y.D>0,'D':y.D==0,'A':y.D<0}[side]; u=np.where(w,pr-1,-1); show(pd.DataFrame(dict(s=y.season.values,u=u)),'365 '+t+' '+side)
ip=1/e.b_h
for side,c in(('H','b_h'),('D','b_d'),('A','b_a')):
    s1(e.b_h>0,side,'all'); 
    for lo,hi in((1,1.3),(1.3,1.6),(1.6,2),(2,3),(3,5),(5,40)): s1(e[c].between(lo,hi),side,f'{lo}-{hi}')
s1((e.rh<4.2)&(e.ra>5.5),'A','home short rest'); s1((e.ra<4.2)&(e.rh>5.5),'H','away short rest'); s1((e.ra<4.2)&(e.rh>5.5),'D','away short rest'); s1((e.rh<4.2)&(e.ra>5.5),'D','home short rest')
