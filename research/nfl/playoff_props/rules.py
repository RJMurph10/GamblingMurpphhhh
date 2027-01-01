import pandas as pd,numpy as np,json,glob,warnings;warnings.filterwarnings('ignore')
import sys;sys.path.insert(0,'/tmp/po')
from m import build,S,cl,d,QB,RB,WR,TE,DF
O=pd.read_pickle('out.pkl')
def rep(l,x,cond,side='under'):
    r=x[~x.post&cond];p=x[x.post&cond]
    if not len(p):print(l,'none');return
    f=(lambda q:q.under) if side=='under' else (lambda q:1-q.under)
    m,s=cl(p,'res');print(f"{l:58s} reg {f(r).mean():.3f} ({len(r)})  post {f(p).mean():.3f} ({int(f(p).sum())}-{int(len(p)-f(p).sum())})  avg vs expected {m:+.1f} ({100*m/p.pred.mean():+.0f}%) t {m/s:+.1f} since17 {f(p[p.season>=2017]).mean():.3f} ({(p.season>=2017).sum()})")
q=O['QB carries (4+ a game)'];y=O['QB rushing yards (4+ car)']
for l,x in(('carries under',q),('rush yds under',y)):
    rep('ROAD running QB '+l,x,x.home==0);rep('HOME running QB '+l,x,x.home==1)
# scrambles vs kneels from play by play 2013+
rows=[]
for s in range(2013,2026):
    f=f'/home/claude/nfv/hist/play_by_play_{s}.parquet' if s<2023 else f'/home/claude/nfv/play_by_play_{s}.parquet'
    p=pd.read_parquet(f,columns=['game_id','season_type','week','rush_attempt','qb_kneel','qb_scramble','rusher_player_id','passer_player_id','posteam','rushing_yards']);p['season']=s
    qbs=set(p.passer_player_id.dropna().value_counts().loc[lambda v:v>100].index);p=p[p.rusher_player_id.isin(qbs)&(p.rush_attempt==1)|((p.qb_kneel==1))]
    rows.append(p)
p=pd.concat(rows);n=p.groupby(['season_type','game_id','posteam']).agg(kn=('qb_kneel','sum'),sc=('qb_scramble','sum'),t=('rush_attempt','size')).reset_index();n['des']=n.t-n.kn-n.sc
print(n.groupby('season_type')[['kn','sc','des','t']].mean().round(2))
x=O['WR catches (3+)'];x2=O['TE catches (2.5+)'];a=pd.concat([x,x2]);ly=d.sort_values(['player_id','season','week']);ly['ly']=ly.groupby(['player_id','season']).receiving_yards.shift();a=a.merge(ly[['player_id','season','week','ly']],on=['player_id','season','week'])
rep('100+ yds last game, catches under, not 3+ dog',a,(a.ly>=100)&(a.spr>-3))
k=O['Field goals made'];rep('3+ underdog kicker over',k,(k.spr<=-3)&(k.rest>5),'over')
W=['SEA','SF','LA','LAC','LV','ARI'];rb=O['RB rushing yards (10+)'];rep('West team, early road, RB rush yds under',rb,rb.team.isin(W)&(rb.home==0)&(rb.gametime.fillna("20:00").str[:2].astype(int)<=13))
t=O['Tackles + assists (4.5+)'];rep('Tackles under, cold: last5 20% below avg',t,t.l5<.8*t.av);rep('Tackles under, all',t,t.av>0)
out=~d.roof.isin(['dome','closed']);
py=O['QB passing yards'];rep('Pass yds under, 15+ wind',py,(py.wind>=15)&~py.roof.isin(['dome','closed']));rep('Pass yds over, all',py,py.av>0,'over')
wr=O['WR receiving yards (3+)'];rep('WR yds under, 15+ wind',wr,(wr.wind>=15)&~wr.roof.isin(['dome','closed']))
rep('RB rush yds under: dog',rb,rb.spr<0);rep('RB: fav',rb,rb.spr>0);rep('RB: fav 7+',rb,rb.spr>=7);rep('RB: wild card',rb,(rb.game_type=='WC')|~rb.post);rep('RB: divisional',rb,(rb.game_type=='DIV')|~rb.post);rep('RB: conf+SB',rb,(rb.game_type.isin(['CON','SB']))|~rb.post)
rep('RB: team won',rb,rb.marg>0);rep('RB: team lost',rb,rb.marg<0)
print('--- control: regular-season games between two playoff teams (wk 8+)')
pt=set(map(tuple,d[d.post][['season','team']].drop_duplicates().values))
for l in O:
    x=O[l];b=[(s,t) in pt and (s,o) in pt for s,t,o in zip(x.season,x.team,x.opp)];x['both']=b;c=x[~x.post&x.both];p=x[x.post]
    m,s=cl(c,'res');m2,s2=cl(p,'res');e=c.pred.mean();print(f"{l:28s} reg both-playoff n {len(c)} {100*m/e:+.1f}% (t {m/s:+.1f}) under {c.under.mean():.3f} | playoffs {100*m2/p.pred.mean():+.1f}% under {p.under.mean():.3f} | diff t {(m2/p.pred.mean()-m/e)/np.hypot(s/e,s2/p.pred.mean()):+.1f}")
