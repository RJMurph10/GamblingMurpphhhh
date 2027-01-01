import sys;sys.path.insert(0,'/tmp/po')
import pandas as pd
O=pd.read_pickle('/tmp/po/out.pkl')
for lab,mn in(('5+',5),('4.5+',4.5),('4+',4),('3+',3)):
  x=O['WR receiving yards (3+)']
  for sp in(3.5,5,6,7,8):
    q=x[x.post&(x.uav>=mn)&(x.spr<=-sp)];r=x[~x.post&(x.uav>=mn)&(x.spr<=-sp)];print(lab,'dog',sp,f"over {(1-q.under).sum():.0f}-{q.under.sum():.0f} {100*(1-q.under.mean()):.0f}% reg {100*(1-r.under.mean()):.0f}% avg {q.res.mean():+.0f} yds")
q=O['Top WR receiving yards (5+)'];q=q[q.post&(q.spr<=-6)];print(q[['season','player_display_name','team','spr','pred','line','receiving_yards']].tail(25).round(0).to_string())
t=O['QB passing TDs'];q=t[t.post&(t.total_line<=42)];print('QB TD under 1.5, total<=42:',(q.passing_tds<1.5).sum(),len(q));r=t[~t.post&(t.total_line<=42)];print(' reg',(r.passing_tds<1.5).mean(),len(r))
