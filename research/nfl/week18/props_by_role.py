import pandas as pd,numpy as np,warnings;warnings.filterwarnings('ignore')
r=pd.read_pickle('/tmp/po/real.pkl')
print(r[r.week==18].groupby(['season','type']).agg(n=('pl','size'),g=('gid','nunique'),teams=('tm',lambda v:sorted(set(v)))).to_string());print(r.groupby('season').week.agg(['min','max']));print(r[r.week==18].mkt.value_counts().head(20))
b=pd.read_pickle('/tmp/w18/b.pkl')
def small(x):
    s=set(x.seeds);bye={1} if x.season>=2020 else {1,2}
    return x.clinched and not x.free and not(s&bye) and(s<={2,3,4} or min(s)>=5)
b['small']=[small(x) for x in b.itertuples()];b['cand']=((b.clinched&b.free)|b.small)&~b.hurt
b['rst']=b.cand&((b.move<=-4)|b.sat);b.to_pickle('/tmp/w18/b2.pkl')
print(b[b.rst].groupby('season').team.apply(list).to_string())
d=pd.read_pickle('/tmp/po/d.pkl');d=d[(d.season>=2002)&(d.season_type=='REG')&d.position.isin(['QB','RB','FB','WR','TE'])].copy()
d['position']=d.position.replace('FB','RB');fx={'OAK':'LV','SD':'LAC','STL':'LA','LAR':'LA','JAC':'JAX'};d['team']=d.team.replace(fx);d['opponent_team']=d.opponent_team.replace(fx)
d=d.sort_values(['player_id','season','week']);g=d.groupby(['player_id','season'])
M={'rushing_yards':'Rush yds','carries':'Carries','receiving_yards':'Rec yds','receptions':'Receptions','passing_yards':'Pass yds'}
for c in list(M)+['targets','attempts']:
    d['a_'+c]=g[c].transform(lambda v:v.shift().rolling(8,min_periods=3).mean())
d['n']=g.cumcount();d['tch']=d.a_carries.fillna(0)+d.a_targets.fillna(0)
d['k']=d.groupby(['season','week','team','position']).tch.rank(ascending=False,method='first')
# role from everyone on the team in the prior 4 weeks, so a resting starter still holds his spot
rows=[]
W={s:b[b.season==s].sec.iloc[0] for s in range(2002,2026)}
fin=[]
for s,w in W.items():
    for wk in(w-1,w):
        p=d[(d.season==s)&(d.week<wk)&(d.week>=wk-6)]
        u=p.groupby(['team','player_id','position']).agg(c=('carries','sum'),t=('targets','sum'),gm=('week','nunique'),pa=('attempts','sum')).reset_index();u=u[u.gm>=2]
        u['use']=np.where(u.position=='RB',u.c+u.t,np.where(u.position=='QB',u.pa,u.t));u['role']=u.groupby(['team','position']).use.rank(ascending=False,method='first').astype(int)
        u['season']=s;u['wk']=wk;u['last']=wk==w;fin.append(u)
u=pd.concat(fin)
v=['player_id','season','week']+list(M)+['targets','attempts']+['a_'+c for c in list(M)+['targets','attempts']]+['player_display_name','spr','total_line']
u=u.merge(d[v],left_on=['player_id','season','wk'],right_on=['player_id','season','week'],how='left');u['played']=u.week.notna()
u=u.merge(b[['season','team','opp','rst','sat','cand','out','free','clinched','stakes'] if 'stakes' in b else ['season','team','opp','rst','sat','cand','out','free','clinched']],on=['season','team'],how='left')
o=b[['season','team','rst']].rename(columns={'team':'opp','rst':'orst'});u=u.merge(o,on=['season','opp'],how='left');u.to_pickle('/tmp/w18/u.pkl')
R=[('QB',1,'passing_yards'),('RB',1,'carries'),('RB',1,'rushing_yards'),('RB',2,'carries'),('RB',2,'rushing_yards'),('RB',3,'carries'),('RB',3,'rushing_yards'),('WR',1,'receiving_yards'),('WR',2,'receiving_yards'),('WR',3,'receiving_yards'),('WR',4,'receiving_yards'),('TE',1,'receiving_yards'),('TE',2,'receiving_yards')]
def tab(name,sel,yr=2002):
    print('\n==',name);
    for pos,k,c in R:
        x=u[(u.position==pos)&(u.role==k)&(u.season>=yr)];x=x[x['a_'+c].fillna(0)>0];ctl=x[~x['last']];f=(ctl[c]/ctl['a_'+c]).median();y=u[(u.position==pos)&(u.role==k)&(u.season>=yr)&u['last']&sel];z=y[y.played&(y['a_'+c]>0)]
        if len(z)<5:continue
        lin=z['a_'+c]*f;ov=(z[c]>lin).sum();un=(z[c]<lin).sum()
        e=z[z.season>=2018];eo=(e[c]>e['a_'+c]*f).sum();print(f"{pos}{k} {M[c]:10s} played {100*y.played.mean():3.0f}%  avg {z['a_'+c].mean():5.1f} → got {z[c].mean():5.1f}  over est. line {ov}-{un} ({100*ov/(ov+un):.0f}%)  2018+: {eo}-{len(e)-eo}")
tab('RESTING TEAM',u.rst==True);tab('OPPONENT OF RESTING TEAM',(u.orst==True)&(u.rst!=True));tab('control: other final week teams in the hunt or eliminated',(u.rst!=True)&(u.orst!=True))
