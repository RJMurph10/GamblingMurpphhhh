import sys;sys.path.insert(0,'/tmp/fill');from blend import *
from sklearn.ensemble import HistGradientBoostingRegressor as H
B='/home/claude/nfv/';f=lambda n,y:pd.read_parquet(f"{B}{'hist/' if y<2023 else ''}{n}_{y}.parquet")
Y=range(2014,2027)
W=pd.concat([f('stats_player_week',y) for y in Y],ignore_index=True);S=pd.concat([f('snap_counts',y) for y in Y],ignore_index=True)
P=pd.read_parquet(B+'players.parquet')[['gsis_id','pfr_id']].dropna().drop_duplicates('pfr_id');S=S.merge(P,left_on='pfr_player_id',right_on='pfr_id')
G=pd.read_csv(B+'games.csv',low_memory=False);G=G[G.season.isin(Y)&G.home_score.notna()]
a=G.assign(team=G.home_team,opp=G.away_team,sp=G.spread_line,hm=1);b=G.assign(team=G.away_team,opp=G.home_team,sp=-G.spread_line,hm=0);T=pd.concat([a,b])[['game_id','season','week','team','opp','sp','hm','total_line','gameday']];T['imp']=T.total_line/2+T.sp/2
S=S[S.position.isin(['RB','FB','HB'])][['game_id','gsis_id','team','offense_pct']]
W=W[['player_id','player_display_name','season','week','team','carries','rushing_yards','targets','receptions','receiving_yards']].rename(columns={'player_id':'gsis_id'})
d=S.merge(T,on=['game_id','team']).merge(W,on=['gsis_id','season','week','team'],how='left')
d['nm']=d.groupby('gsis_id').player_display_name.transform(lambda x:x.ffill().bfill());V=['carries','rushing_yards','targets','receptions','receiving_yards'];d[V]=d[V].fillna(0.)
tc=W.groupby(['season','week','team']).carries.sum().rename('tc').reset_index();T=T.merge(tc,on=['season','week','team'],how='left').sort_values(['team','season','week'])
T['ptc']=T.groupby('team').tc.transform(lambda x:x.shift(1).ewm(halflife=6).mean());ry=W.groupby(['season','week','team']).rushing_yards.sum().rename('ry').reset_index()
o=T.merge(ry,on=['season','week','team']);al=o[['season','week','opp','ry','tc']].rename(columns={'opp':'team'}).sort_values(['team','season','week']);al['da']=al.groupby('team').ry.transform(lambda x:x.shift(1).ewm(halflife=8).mean());al['dc']=al.groupby('team').tc.transform(lambda x:x.shift(1).ewm(halflife=8).mean())
d=d.merge(T[['season','week','team','ptc','tc']],on=['season','week','team']).merge(al[['season','week','team','da','dc']].rename(columns={'team':'opp'}),on=['season','week','opp'],how='left').sort_values(['season','week']).reset_index(drop=True)
d['sh']=d.carries/d.tc.clip(1);g=d.groupby('gsis_id')
for c,h in(('carries',3),('carries',8),('sh',3),('sh',8),('offense_pct',2),('offense_pct',6),('rushing_yards',4),('targets',4)):d[f'{c}_{h}']=g[c].transform(lambda x:x.shift(1).ewm(halflife=h).mean())
cy,cc=g.rushing_yards.cumsum()-d.rushing_yards,g.carries.cumsum()-d.carries;d['ypc']=(cy+4.3*60)/(cc+60);d['n']=g.cumcount();d['lastsn']=g.offense_pct.shift(1);d['lastsh']=g.sh.shift(1)
# backs who carried for this team in its last 4 games (same season): their usual share, and whether they're out today
gm=T[['team','season','week','game_id']].sort_values(['team','season','week']);R=[];by={k:v for k,v in d.groupby(['team','season'])}
for (t,s),z in gm.groupby(['team','season']):
    q=by.get((t,s))
    if q is None:continue
    wk=z.week.tolist()
    for i,(w,gid) in enumerate(zip(z.week,z.game_id)):
        pw=wk[max(0,i-4):i];cur=q[q.week==w];r=q[q.week.isin(pw)]
        u=r[r.carries+r.offense_pct>0].groupby('gsis_id').agg(sh=('sh','mean'),sn=('offense_pct','mean'),k=('week','size')) if len(r) else None
        act=set(cur.gsis_id)
        for p in act:
            if u is None:R.append((gid,p,0,0,0,0,np.nan));continue
            x=u[~u.index.isin(act)];c=u[u.index.isin(act)&(u.index!=p)];R.append((gid,p,x.sh.sum(),x.sn.sum(),c.sh.sum(),c.sh.max() if len(c) else 0,u.sh.get(p,0)))
d=d.merge(pd.DataFrame(R,columns='game_id gsis_id vsh vsn csh cmx ush'.split()),on=['game_id','gsis_id'],how='left')
d['room']=d.ush/(d.ush+d.csh).clip(.05);d['nsh']=d.ush+d.vsh*d.ush/(d.ush+d.csh).clip(.05);d['nc']=d.nsh*d.ptc
F='carries_3 carries_8 sh_3 sh_8 offense_pct_2 offense_pct_6 rushing_yards_4 targets_4 ypc n lastsn lastsh vsh vsn csh cmx ush room nsh nc ptc da dc sp total_line imp hm week'.split()
d=d[d.n>0];kw=dict(loss='absolute_error',max_iter=350,learning_rate=.04,max_leaf_nodes=14,min_samples_leaf=40,l2_regularization=5)
Z=pd.read_pickle('/tmp/fill/sharp2.pkl');out=[]
for y in(2025,2026):
    tr,te=d[d.season<y],d[d.season==y].copy()
    for c,m in(('carries','Carries'),('rushing_yards','Rush yds')):
        hm=sum(H(**kw,random_state=s).fit(tr[F],tr[c]).predict(te[F]) for s in range(4))/4
        q=Z[(Z.yr==y)&(Z.m==m)&(Z.rb==1)].merge(te[['game_id','gsis_id','vsh']].assign(rbm=hm),on=['game_id','gsis_id'],how='left');out.append(q)
Q=pd.concat(out);print('priced backs with a new number',Q.rbm.notna().mean().round(3));Q=Q[Q.rbm.notna()].copy();Q['avg2']=(Q.rbm+Q.cal)/2;Q['mix']=(Q.rbm+Q.line)/2;e=lambda q,c:(q.act-q[c]).abs().mean()
def sh(n,q):print(f"{n:34s} n {len(q):4d} | old {e(q,'cal'):.2f} ({100*(e(q,'cal')/e(q,'line')-1):+.1f}%) | new {e(q,'rbm'):.2f} ({100*(e(q,'rbm')/e(q,'line')-1):+.1f}%) | both averaged {100*(e(q,'avg2')/e(q,'line')-1):+.1f}% | LINE {e(q,'line'):.2f} | new+line {100*(e(q,'mix')/e(q,'line')-1):+.1f}%")
for (m,y),q in Q.groupby(['m','yr']):sh(f'{m} {y}',q)
for m,q in Q.groupby('m'):sh(f'{m} a back out (15%+ of carries)',q[q.vsh>=.15]);sh(f'{m} nobody out',q[q.vsh<.05])
B_=Q[Q.o.abs().between(100,200)&Q.u.abs().between(100,200)&(Q.act!=Q.line)].copy();B_['gid']=B_.game_id;gp=(B_.rbm-B_.line)/B_.line.clip(1)
for t in(.1,.2):
    for s,c in(('under',gp<=-t),('over',gp>=t)):
        v=B_[c].copy();v['r']=np.where((v.act<v.line) if s=='under' else (v.act>v.line),pay(v.u if s=='under' else v.o),-1);print('bets',s,f'{t:.0%}+',rec(v[v.yr==2025]),'|',rec(v[v.yr==2026]))
Q.to_pickle('/tmp/fill/rbq.pkl')
