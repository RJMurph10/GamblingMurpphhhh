import pandas as pd,numpy as np
x=pd.read_csv('/home/claude/roi/nbat/open.csv'); x=x[x.line_total.between(150,280)&x.pred_total.notna()&x.home_pts.notna()].copy(); x['d']=pd.to_datetime(x.date); x=x.sort_values('d').reset_index(drop=True)
a=pd.read_csv('/home/claude/roi/nbat/open.csv'); st=pd.to_datetime(a.date).groupby(a.season).min(); x['di']=(x.d-x.season.map(st)).dt.days; x['T']=x.home_pts+x.away_pts; x['e']=x.pred_total-x.line_total; x['r']=x['T']-x.line_total
print(x.groupby('season').agg(n=('T','size'),line=('line_total','mean'),pts=('T','mean')).round(1).T.to_string())
u=lambda q:np.where(np.sign(q.r)==np.sign(q.e),1/1.1,np.where(q.r==0,0,-1.))
B=[(0,10),(10,21),(21,42),(42,80),(80,250)]
print('\nNBA days in | games | our miss | opener miss | our bias(ours-actual) | opener bias | size of our gap | share of gap that proves right (slope±se)| 8+ gap record')
for lo,hi in B:
    q=x[x.di.between(lo,hi-1)]; b=(q.e*q.r).sum()/(q.e**2).sum(); se=(q.r-b*q.e).std()/np.sqrt((q.e**2).sum()); z=q[q.e.abs()>=8]; w=u(z); print(f'{lo}-{hi} {len(q)} {(q.pred_total-q["T"]).abs().mean():.2f} {q.r.abs().mean():.2f} {(q.pred_total-q["T"]).mean():+.2f} {-q.r.mean():+.2f} {q.e.abs().mean():.2f} {b:.2f}±{se:.2f} | {(w>0).sum()}-{(w<0).sum()} {100*w.mean():+.1f}% share {len(z)/len(q):.0%}')
# season by season: does the slope drop early?
R=[]
for s,g in x.groupby('season'):
    f=lambda q:(q.e*q.r).sum()/(q.e**2).sum() if len(q)>30 else np.nan; w0=u(g[(g.di<10)&(g.e.abs()>=5)]); w1=u(g[(g.di>=10)&(g.e.abs()>=5)]); R.append((s,f(g[g.di<21]),f(g[g.di>=21]),w0.sum().round(1),len(w0),100*w1.mean() if len(w1) else np.nan))
R=pd.DataFrame(R,columns='s early later u5_first10 n later5_roi'.split()); print(R.round(2).to_string()); print('seasons early slope below later',(R.early<R.later).sum(),len(R)); 
# reasons: league scoring moved from last season; roster turnover shows as team drift
print('\nleague scoring change from last season vs our bias in first 10 days')
m=x.groupby('season')['T'].mean(); 
for s in m.index[1:]:
    if s-1 in m.index: q=x[(x.season==s)&(x.di<10)]; print(s,'change',round(m[s]-m[s-1],1),'our bias',round((q.pred_total-q['T']).mean(),1),'line bias',round((q.line_total-q['T']).mean(),1),len(q))
x.to_pickle('/tmp/nbatot.pkl')
