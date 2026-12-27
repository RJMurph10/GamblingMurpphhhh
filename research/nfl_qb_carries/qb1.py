import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
Yrs=range(2013,2027); path=lambda k,y:(f'hist/{k}_{y}.parquet' if y<2023 else f'{k}_{y}.parquet')
P=[]
for y in Yrs:
    p=pd.read_parquet(path('play_by_play',y),columns=['game_id','season','week','season_type','posteam','defteam','home_team','rusher_player_id','passer_player_id','rush_attempt','qb_kneel','qb_scramble','qb_dropback','sack','rushing_yards','score_differential','spread_line','qb_hit','play_type'])
    P.append(p)
p=pd.concat(P); 
r=p[(p.rush_attempt==1)&p.rusher_player_id.notna()].groupby(['game_id','posteam','rusher_player_id']).agg(car=('rush_attempt','size'),kn=('qb_kneel','sum'),sc=('qb_scramble','sum'),ry=('rushing_yards','sum')).reset_index().rename(columns={'rusher_player_id':'id'})
d=p[(p.qb_dropback==1)].copy(); d['id']=d.passer_player_id.fillna(d.rusher_player_id)
a=d.groupby(['game_id','posteam','id']).agg(db=('qb_dropback','size'),sk=('sack','sum')).reset_index().sort_values('db').drop_duplicates(['game_id','posteam'],keep='last')
g=p.groupby('game_id').agg(season=('season','first'),week=('week','first'),st=('season_type','first'),home=('home_team','first'),sp=('spread_line','first')).reset_index()
q=a.merge(r,on=['game_id','posteam','id'],how='left').merge(g,on='game_id'); q[['car','kn','sc','ry']]=q[['car','kn','sc','ry']].fillna(0); q['des']=q.car-q.kn-q.sc; q['ishome']=q.posteam==q.home; q['spr']=np.where(q.ishome,q.sp,-q.sp)
q=q.sort_values(['id','season','week'])
G=q.groupby(['id','season'])
for c in('car','kn','sc','des'):
    q['a_'+c]=G[c].transform(lambda s:s.shift().expanding().mean()); q['l3_'+c]=G[c].transform(lambda s:s.shift().rolling(3,min_periods=2).mean())
q['n']=G.cumcount(); q['last']=G.car.shift(); q['lastsk']=G.sk.shift(); q['gapwk']=q.week-G.week.shift()
# injuries
I=[]
for y in Yrs:
    i=pd.read_parquet(path('injuries',y)); I.append(i[['season','week','gsis_id','report_primary_injury','practice_primary_injury','report_status','practice_status']])
i=pd.concat(I).drop_duplicates(['season','week','gsis_id'],keep='last'); i['inj']=i.practice_primary_injury.fillna(i.report_primary_injury).fillna('').astype(str)
i['leg']=i.inj.str.contains('Knee|Ankle|Hamstring|Foot|Calf|Quad|Groin|Hip|Toe|Achilles|Fibula|Thigh|Leg|Shin|Heel|Tibia|Glute|Lower',case=False); i['real']=(i.inj!='')&~i.inj.str.contains('Not injury|rest|personal|Illness',case=False)
i['lim']=i.practice_status.fillna('').str.contains('Limited|Did Not'); i['out']=i.report_status.eq('Out')|i.report_status.eq('Doubtful')
q=q.merge(i[['season','week','gsis_id','inj','leg','real','lim','out','report_status']].rename(columns={'gsis_id':'id'}),on=['season','week','id'],how='left')
for c in('leg','real','lim','out'): q[c]=q[c].eq(True)
D={}
for t in i.itertuples(): D.setdefault((t.gsis_id,t.season),[]).append((t.week,t.leg,t.real,t.out))
def past(r,k,n):
    return any((r.week-n<=w<r.week) and v[k] for w,*v in D.get((r.id,r.season),[]))
q['leg4']=[past(t,0,4) for t in q.itertuples()]; q['legS']=[past(t,0,30) for t in q.itertuples()]; q['inj4']=[past(t,1,4) for t in q.itertuples()]; q['outS']=[past(t,2,30) for t in q.itertuples()]; q['out4']=[past(t,2,4) for t in q.itertuples()]
q['legoutS']=[any(w<t.week and a and c for w,a,b,c in D.get((t.id,t.season),[])) for t in q.itertuples()]
q['injNow']=q.real; q['legNow']=q.leg&q.real
q.to_pickle('qb.pkl')
if __name__=='__main__':
    z=q[(q.n>=3)&(q.a_car>=4)&(q.db>=10)&(q.st=='REG')].copy(); z['d']=z.car-z.a_car; z['dn']=(z.car-z.kn)-(z.a_car-z.a_kn); z['dk']=z.kn-z.a_kn
    def L(n,m):
        for lab,w in(('2013-23',z.season<=2023),('2024-26',z.season>=2024)):
            u=z[m&w]; v=z[~m&w]; se=np.sqrt(u.d.var()/len(u)+v.d.var()/len(v)); print(f'{n:34}{lab} n={len(u):4} change {u.d.mean():+.2f} (kneels {u.dk.mean():+.2f}) others {v.d.mean():+.2f} diff {u.d.mean()-v.d.mean():+.2f} t {(u.d.mean()-v.d.mean())/se:+.1f}')
    L('road',~z.ishome); L('road, dog',~z.ishome&(z.spr<0)); L('road, fav',~z.ishome&(z.spr>0)); L('home, fav',z.ishome&(z.spr>0))
    for c in('legNow','injNow','lim','leg4','legS','inj4','out4','outS','legoutS'): L(c,z[c]); L('  road & '+c,z[c]&~z.ishome)
    L('last game 8+ carries',z['last']>=8); L('last 3 above avg 1+',z.l3_car>=z.a_car+1); L('missed week(s)',z.gapwk>=3)
    hi=z.a_des/(z.a_car-z.a_kn).clip(lower=.1); L('mostly designed (50%+)',hi>=.5); L('  road mostly designed',(hi>=.5)&~z.ishome); L('  road mostly scrambles',(hi<.5)&~z.ishome)
