import pandas as pd,numpy as np,warnings,sys;warnings.filterwarnings('ignore');sys.path.insert(0,'/tmp/po')
from m import d,cl
O=pd.read_pickle('out.pkl')
exec(open('r.py').read().split("def rep")[1].join(['def rep','']).split("q=O['QB carries (4+")[0])
# 1 big-play WRs in wind, closer to the live rule
f=sorted(__import__('glob').glob('/tmp/po/h/*.parquet')+__import__('glob').glob('/home/claude/nfv/hist/stats_player_week_*.parquet')+__import__('glob').glob('/home/claude/nfv/stats_player_week_*.parquet'))
z=pd.concat([pd.read_parquet(x,columns=['player_id','season','week','receiving_20']) for x in f]);z=z[z.season<=2025]
w=O['WR receiving yards (3+)'].merge(z,on=['player_id','season','week'],how='left')
c=d.merge(z,on=['player_id','season','week'],how='left').sort_values(['player_id','season','week']);g=c.groupby(['player_id','season']);c['bp']=(g.receiving_20.cumsum()-c.receiving_20)/(g.receptions.cumsum()-c.receptions).clip(lower=1)
w=w.merge(c[['player_id','season','week','bp']],on=['player_id','season','week'])
for bp in(.15,.18,.2):rep(f'WR big-play {bp}+, exp 40+, wind 15+ under',w,(w.bp>=bp)&(w.pred>=40)&(w.wind>=15)&~w.roof.isin(['dome','closed']))
rep('same WRs, no wind',w,(w.bp>=.18)&(w.pred>=40)&~((w.wind>=15)&~w.roof.isin(['dome','closed'])))
# 2 first game back
tw={k:sorted(v) for k,v in d.groupby(['team','season']).week.unique().items()};pl=d.groupby(['player_id','season']).week.agg(set).to_dict()
a=pd.concat([O['WR catches (3+)'],O['TE catches (2.5+)'],O['RB catches (2+)']])
def miss(p,s,t,k):
    n=0
    for x in reversed([x for x in tw[(t,s)] if x<k]):
        if x in pl[(p,s)]:break
        n+=1
    return n
a['miss']=[miss(*r) for r in a[['player_id','season','team','week']].itertuples(index=False)]
L=d[~d.post].groupby('season').week.max().to_dict()
firstpost=d[d.post].groupby(['season','team']).week.min().to_dict();a['fp']=[firstpost.get((s,t))==k for s,t,k in zip(a.season,a.team,a.week)]
rep('first game back (1-2 missed), catches under',a,a.miss.between(1,2));rep('  of which missed only the finale (rest)',a,(a.miss==1)&(a.fp|~a.post))
# 3 wind for QBs by era, and threshold
p=O['QB passing yards'];o=~p.roof.isin(['dome','closed'])
for lo,hi in((0,10),(10,15),(15,99),(20,99)):rep(f'pass yds under wind {lo}-{hi}',p,o&(p.wind>=lo)&(p.wind<hi))
# 4 QB carries over
q=O['QB carries (all)']
for l,m in(('all',q.av>=0),('avg<3',q.av<3),('3-5',q.av.between(3,5)),('5+',q.av>=5),('fav',q.spr>0),('dog',q.spr<0)):rep('QB carries over '+l,q,m,'over')
# 5 RB since 2017 by year, star usage
r=O['RB rushing yards (10+)'];print(r[r.post&(r.season>=2012)].groupby('season').agg(n=('under','size'),u=('under','mean'),res=('res','mean')).round(2).T.to_string())
q=q[q.post&(q.season>=2012)];print(q.groupby('season').agg(n=('under','size'),u=('under','mean'),res=('res','mean')).round(2).T.to_string())
