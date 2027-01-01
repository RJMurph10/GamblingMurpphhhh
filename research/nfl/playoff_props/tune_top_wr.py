import pandas as pd,numpy as np,warnings,sys;warnings.filterwarnings('ignore');sys.path.insert(0,'/tmp/po')
O=pd.read_pickle('/tmp/po/out.pkl');d=pd.read_pickle('/tmp/po/d.pkl')
x=O['WR receiving yards (3+)'].copy();c=O['WR catches (3+)'][['player_id','season','week','res','under','receptions','line']].rename(columns={'res':'cres','under':'cund','line':'cline','receptions':'rec2'})
x=x.merge(c,on=['player_id','season','week'],how='left')
# team rank by avg catches, season share, opp pass yards allowed
w=d[d.position.isin(['WR'])].sort_values(['player_id','season','week']);g=w.groupby(['player_id','season']);w['ts']=(g.targets.cumsum()-w.targets)/g.cumcount().clip(lower=1);w['rya']=(g.receiving_yards.cumsum()-w.receiving_yards)/g.cumcount().clip(lower=1)
x=x.merge(w[['player_id','season','week','ts']],on=['player_id','season','week'])
x['rk']=x.groupby(['season','week','team']).uav.rank(ascending=False,method='first')
b=(x.uav>=5)&(x.spr<=-6)
def rep(l,m):
    r=x[~x.post&m];p=x[x.post&m]
    if len(p)<4:return
    w=(1-p.under).sum();er=' '.join(f"{(1-p[p.season.between(a,z)].under).sum():.0f}-{p[p.season.between(a,z)].under.sum():.0f}" for a,z in((1999,2007),(2008,2016),(2017,2025)))
    print(f"{l:40s}{w:.0f}-{len(p)-w:.0f} ({100*w/len(p):.0f}%) avg {p.res.mean():+.0f}  catches over {(1-p.cund).sum():.0f}-{p.cund.sum():.0f} | {er} | reg {100*(1-r.under).mean():.0f}% ({len(r)})")
rep('ALL',b)
for l,m in(('his team no.1 WR',x.rk==1),('no.2+',x.rk>1),('targets 9+',x.ts>=9),('targets 7-9',x.ts.between(7,8.99)),('targets <7',x.ts<7),('avg 5-5.9',x.uav<6),('avg 6+',x.uav>=6),('dog 6-6.5',x.spr>-7),('dog 7-9.5',x.spr.between(-9.5,-7)),('dog 10+',x.spr<=-10),('home dog',x.home==1),('road',x.home==0),('WC',(x.game_type=='WC')|~x.post),('DIV',(x.game_type=='DIV')|~x.post),('CON/SB',x.game_type.isin(['CON','SB'])|~x.post),('total 46+',x.total_line>=46),('total <46',x.total_line<46),('dome',x.roof.isin(['dome','closed'])),('outdoors',~x.roof.isin(['dome','closed'])),('wind 10+',x.wind>=10),('exp 70+ yds',x.pred>=70),('exp <70',x.pred<70),('recent form up (l5>avg)',x.l5>x.av),('recent form down',x.l5<=x.av),('opp allows more than avg',x.al>0),('opp allows less',x.al<=0),('team lost',x.marg<0),('lost by 10+',x.marg<=-10),('kept within 9 or won',x.marg>-10)):rep('  '+l,b&m)
p=x[x.post&b];print('players',p.player_display_name.nunique(),p.player_display_name.value_counts().head(6).to_dict(),'games',p.game_id.nunique())
g1=p.groupby('game_id').agg(o=('under',lambda v:(1-v).sum()),n=('under','size'));print('by game: any over',(g1.o>=g1.n/2).mean())
for k in range(0,40,10):rep(f'  line+{k/10*5:.0f}yds',b) if 0 else None
for a in(0,5,10,15):print('over his line by',a,'harder:',(p.receiving_yards>p.line+a).sum(),len(p), 'reg',round((x[~x.post&b].receiving_yards>x[~x.post&b].line+a).mean(),2))
t=O['TE receiving yards (2.5+)'];r=t[t.post&(t.spr<=-6)];print('TE dog6+',(1-r.under).sum(),len(r),'TE 4+ catches',(1-r[r.uav>=4].under).sum(),(r.uav>=4).sum())
q=O['QB passing yards'];r=q[q.post&(q.spr<=-6)];print('QB pass yds dog6+ over',(1-r.under).sum(),len(r),'same games as WR spot',(1-r[r.game_id.isin(p.game_id)].under).sum(),r.game_id.isin(p.game_id).sum())
# when do the yards come: quarter shares and margin, pbp 2012+
f=lambda s:f'/home/claude/nfv/hist/play_by_play_{s}.parquet' if s<2023 else f'/home/claude/nfv/play_by_play_{s}.parquet'
import os
o=[]
for s in range(2012,2026):
    if not os.path.exists(f(s)):continue
    z=pd.read_parquet(f(s),columns=['game_id','qtr','receiver_player_id','receiving_yards','score_differential','pass_attempt']);z=z[z.receiving_yards.notna()];z['season']=s;o.append(z)
z=pd.concat(o);
for n,k in(('post',x[x.post&b]),('reg',x[~x.post&b])):
    m=z.merge(k[['game_id','player_id']],left_on=['game_id','receiver_player_id'],right_on=['game_id','player_id']);N=k[k.season>=2012].shape[0]
    print(n,N,'yds per game by qtr',(m.groupby('qtr').receiving_yards.sum()/N).round(1).to_dict(),'while down 9+',round(m[m.score_differential<=-9].receiving_yards.sum()/N,1),'4th down 17+',round(m[(m.score_differential<=-17)&(m.qtr==4)].receiving_yards.sum()/N,1))
print('######')
top=x.rk==1
for s in(3.5,4.5,5.5,6,6.5,7,7.5,8.5):rep(f'no.1 WR 5+, dog {s}+',top&(x.uav>=5)&(x.spr<=-s))
for a in(3.5,4,4.5,5,5.5,6):rep(f'no.1 WR avg {a}+, dog 6+',top&(x.uav>=a)&(x.spr<=-6));
for a in(4,5):rep(f'no.1 WR avg {a}+, dog 7+',top&(x.uav>=a)&(x.spr<=-7))
t=x[x.post&b&top];print('no.1: beats line by 5/10/15 more:',[(int((t.receiving_yards>t.line+a).sum()),len(t)) for a in(5,10,15)])
B=pd.read_pickle('/tmp/po2/p.pkl');pp=x[x.post&b&top].merge(B[['game_id','meet']],on='game_id');print('rematch over',(1-pp[pp.meet>0].under).sum(),(pp.meet>0).sum(),'first',(1-pp[pp.meet==0].under).sum(),(pp.meet==0).sum())
s=pd.read_parquet('/home/claude/nfv/stats_player_week_2026.parquet') if __import__('os').path.exists('/home/claude/nfv/stats_player_week_2026.parquet') else None
if s is not None:
    s=s[(s.position=='WR')];print('2026 through week',s.week.max());G=pd.read_csv('/home/claude/nfv/games.csv',low_memory=False);G=G[(G.season==2026)&G.result.notna()];W={}
    for r in G.itertuples():
        for tm,m in((r.home_team,r.result),(r.away_team,-r.result)):W.setdefault(tm,[0,0]);W[tm][0 if m>0 else 1]+=1
    a=s.groupby(['team','player_display_name']).agg(g=('week','nunique'),rec=('receptions','mean'),yd=('receiving_yards','mean')).reset_index();a=a[a.g>=6].sort_values('rec',ascending=False).drop_duplicates('team');a['rec_']=a.team.map(lambda t:W.get(t));print(a[a.rec>=4.8].round(1).to_string(index=False))
