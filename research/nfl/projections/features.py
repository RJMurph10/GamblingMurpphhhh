"""Every NFL player-game since 2014 with only what was known before kickoff. OUT='report' uses the injury report, 'actual' the players who played (ceiling only)."""
import pandas as pd,numpy as np,sys
OUT=sys.argv[1] if len(sys.argv)>1 else 'report'
B='/home/claude/nfv/';f=lambda n,y:pd.read_parquet(f"{B}{'hist/' if y<2023 else ''}{n}_{y}.parquet");Y=range(2014,2027)
V=['completions','attempts','passing_yards','passing_tds','passing_interceptions','passing_epa','sacks_suffered','passing_air_yards','carries','rushing_yards','targets','receptions','receiving_yards','receiving_air_yards','receiving_first_downs']
W=pd.concat([f('stats_player_week',y)[['player_id','player_display_name','position','season','week','team']+V] for y in Y],ignore_index=True).rename(columns={'player_id':'gsis_id','position':'wpos'})
S=pd.concat([f('snap_counts',y)[['game_id','pfr_player_id','position','team','offense_pct','defense_pct']] for y in Y],ignore_index=True)
P=pd.read_parquet(B+'players.parquet')[['gsis_id','pfr_id']].dropna().drop_duplicates('pfr_id');S=S.merge(P,left_on='pfr_player_id',right_on='pfr_id')
I=pd.concat([f('injuries',y)[['season','week','team','gsis_id','report_status']] for y in Y],ignore_index=True).drop_duplicates(['season','week','gsis_id'],keep='last')
G=pd.read_csv(B+'games.csv',low_memory=False);G=G[G.season.isin(Y)&G.home_score.notna()]
c=['game_id','season','week','total_line','temp','wind','roof','surface']
T=pd.concat([G.assign(team=G.home_team,opp=G.away_team,sp=G.spread_line,hm=1,rest=G.home_rest,qb=G.home_qb_id),G.assign(team=G.away_team,opp=G.home_team,sp=-G.spread_line,hm=0,rest=G.away_rest,qb=G.away_qb_id)])[c+['team','opp','sp','hm','rest','qb']]
T['imp']=T.total_line/2+T.sp/2;ind=T.roof.isin(['dome','closed']);T['wd']=np.where(ind,0,T.wind);T['tp']=np.where(ind,70,T.temp);T['ind']=ind*1
T=T.sort_values(['team','season','week']).reset_index(drop=True)
tm=W.groupby(['season','week','team'])[V].sum().add_prefix('T_').reset_index();T=T.merge(tm,on=['season','week','team'],how='left')
T['T_pr']=T.T_attempts/(T.T_attempts+T.T_carries);T['T_plays']=T.T_attempts+T.T_carries+T.T_sacks_suffered;T['T_ypa']=T.T_passing_yards/T.T_attempts.clip(1)
ew=lambda g,h:g.transform(lambda x:x.shift(1).ewm(halflife=h).mean())
tf=[]
for k in('T_attempts','T_carries','T_pr','T_plays','T_passing_yards','T_ypa','T_passing_epa','T_sacks_suffered'):T['t'+k[1:]]=ew(T.groupby('team')[k],5);tf.append('t'+k[1:])
# what the defence allowed
pg=W.assign(pg=W.wpos.map({'WR':'WR','TE':'TE','RB':'RB','FB':'RB'}));pv=pg.dropna(subset=['pg']).pivot_table(index=['season','week','team'],columns='pg',values=['targets','receptions','receiving_yards'],aggfunc='sum');pv.columns=[f'A_{b}_{a}' for a,b in pv.columns];AP=list(pv.columns)
A=T.merge(pv.reset_index(),on=['season','week','team'],how='left')[['season','week','opp','T_attempts','T_completions','T_passing_yards','T_ypa','T_passing_epa','T_carries','T_rushing_yards','T_plays','T_pr','T_sacks_suffered']+AP].rename(columns={'opp':'team'}).sort_values(['team','season','week'])
df=[]
for k in [c for c in A if c[:2] in('T_','A_')]:A['d'+k]=ew(A.groupby('team')[k],7);df.append('d'+k)
T=T.merge(A[['season','week','team']+df].rename(columns={'team':'opp'}),on=['season','week','opp'],how='left')
# player rows
O=S[S.offense_pct>0][['game_id','gsis_id','team','offense_pct','position']]
d=O.merge(T,on=['game_id','team']).merge(W.drop(columns='wpos'),on=['gsis_id','season','week','team'],how='left')
d=d[d.position.isin(['QB','RB','FB','HB','WR','TE'])];d['position']=d.position.replace({'FB':'RB','HB':'RB'});d[V]=d[V].fillna(0.)
d['nm']=d.groupby('gsis_id').player_display_name.transform(lambda x:x.ffill().bfill());d=d.sort_values(['season','week']).reset_index(drop=True)
d['tsh']=d.targets/d.T_targets.clip(1);d['csh']=d.carries/d.T_carries.clip(1);d['ash']=d.receiving_air_yards/d.T_receiving_air_yards.clip(1);d['ptp']=d.attempts/d.T_attempts.clip(1)
g=d.groupby('gsis_id');pf=[]
for k,hs in dict(offense_pct=(2,6),tsh=(3,10),csh=(3,10),ash=(6,),targets=(3,10),receptions=(3,10),receiving_yards=(3,10),carries=(3,10),rushing_yards=(4,10),attempts=(3,10),completions=(5,),passing_yards=(3,10),receiving_first_downs=(8,),passing_epa=(8,),sacks_suffered=(8,)).items():
    for h in hs:d[f'{k}_{h}']=ew(g[k],h);pf.append(f'{k}_{h}')
cs=lambda k:g[k].cumsum()-d[k]
pm={'WR':(.62,8.),'TE':(.67,7.4),'RB':(.76,5.9),'QB':(.7,6.)};a=d.position.map(lambda p:pm[p][0]);b=d.position.map(lambda p:pm[p][1])
d['cr']=(cs('receptions')+a*40)/(cs('targets')+40);d['ypt']=(cs('receiving_yards')+b*60)/(cs('targets')+60);d['adot']=(cs('receiving_air_yards')+8*30*(d.position!='RB'))/(cs('targets')+30)
d['ypc']=(cs('rushing_yards')+4.3*60)/(cs('carries')+60);d['ypa']=(cs('passing_yards')+7*150)/(cs('attempts')+150);d['cmp']=(cs('completions')+.63*150)/(cs('attempts')+150);d['n']=g.cumcount();d['lsn']=g.offense_pct.shift(1);d['lts']=g.tsh.shift(1);d['lcs']=g.csh.shift(1)
pf+=['cr','ypt','adot','ypc','ypa','cmp','n','lsn','lts','lcs']
# today's passer, as he was coming in
q=d[d.position=='QB'][['game_id','gsis_id','ypa','cmp','attempts_10','passing_epa_8','n']].rename(columns={'gsis_id':'qb','ypa':'q_ypa','cmp':'q_cmp','attempts_10':'q_att','passing_epa_8':'q_epa','n':'q_n'});d=d.merge(q,on=['game_id','qb'],how='left')
d['newqb']=(d.qb!=d.groupby(['gsis_id']).qb.shift(1))*1
# who's out: usual share over the team's last 4 games this season
st=I[I.report_status.isin(['Out','Doubtful'])];bad=set(zip(st.season,st.week,st.gsis_id));rep=set(zip(I.season,I.week,I.gsis_id))
L=S.merge(T[['game_id','team','season','week']],on=['game_id','team']).merge(W[['gsis_id','season','week','team','carries','targets']],on=['gsis_id','season','week','team'],how='left').merge(tm[['season','week','team','T_carries','T_targets']],on=['season','week','team'],how='left')
L['cs']=(L.carries/L.T_carries.clip(1)).fillna(0);L['ts']=(L.targets/L.T_targets.clip(1)).fillna(0);L['pg']=L.position.replace({'FB':'RB','HB':'RB','G':'OL','T':'OL','C':'OL','OT':'OL','OG':'OL','CB':'DB','S':'DB','SS':'DB','FS':'DB','DB':'DB','DE':'DL','DT':'DL','NT':'DL','LB':'LB','OLB':'LB','ILB':'LB','MLB':'LB'})
by={k:v for k,v in L.groupby(['team','season'])};R=[];TM=[];hit=[]
for (t,s),z in T.groupby(['team','season']):
    Q=by.get((t,s))
    if Q is None:continue
    wk=z.week.tolist();wq={w:v for w,v in Q.groupby('week')}
    for i,(w,gid) in enumerate(zip(z.week,z.game_id)):
        cur=wq.get(w);played=set(cur.gsis_id) if cur is not None else set();r=[wq[x] for x in wk[max(0,i-4):i] if x in wq]
        if not r:TM.append((gid,t,0,0,0,0,0,0,0,0));[R.append((gid,p,0,0,0,0,0,0)) for p in played];continue
        last=set(r[-1].gsis_id);u=pd.concat(r).groupby('gsis_id').agg(cs=('cs','mean'),ts=('ts','mean'),sn=('offense_pct','mean'),ds=('defense_pct','mean'),pg=('pg','first'))
        if OUT=='actual':gone=~u.index.isin(played)
        else:gone=np.array([(s,w,p) in bad or (p not in last and (s,w,p) not in rep) for p in u.index])
        ac=~u.index.isin(played);hit.append(((gone&ac&(u.sn>.3)).sum(),(gone&(u.sn>.3)).sum(),(ac&(u.sn>.3)).sum()))
        o=u[gone];sk=lambda p,c:o.loc[o.pg==p,c].sum()
        TM.append((gid,t,sk('WR','ts'),sk('TE','ts'),sk('RB','ts'),sk('RB','cs'),sk('OL','sn'),sk('DB','ds'),sk('DL','ds'),sk('LB','ds')))
        inn=u[~gone]
        for p in played:
            if p not in u.index:R.append((gid,p,0,0,0,0,0,0));continue
            pg_=u.pg[p];m=inn[(inn.pg==pg_)&(inn.index!=p)];R.append((gid,p,u.ts[p],u.cs[p],m.ts.sum(),m.ts.max() if len(m) else 0,m.cs.sum(),m.cs.max() if len(m) else 0))
h=np.array(hit).sum(0);print('out list: right %.0f%%, caught %.0f%%'%(100*h[0]/h[1],100*h[0]/h[2]))
TM=pd.DataFrame(TM,columns='game_id team o_wr o_te o_rbt o_rbc o_ol o_db o_dl o_lb'.split());d=d.merge(TM,on=['game_id','team'],how='left').merge(TM.rename(columns={'team':'opp','o_db':'x_db','o_dl':'x_dl','o_lb':'x_lb'})[['game_id','opp','x_db','x_dl','x_lb']],on=['game_id','opp'],how='left')
d=d.merge(pd.DataFrame(R,columns='game_id gsis_id uts ucs mts mtx mcs mcx'.split()).drop_duplicates(['game_id','gsis_id']),on=['game_id','gsis_id'],how='left')
d['ov']=d.o_wr+d.o_te+d.o_rbt;d['nts']=d.uts/(1-d.ov.clip(0,.6));d['ncs']=d.ucs/(1-d.o_rbc.clip(0,.8));d['ntg']=d.nts*d.t_attempts;d['nca']=d.ncs*d.t_carries
of=['o_wr','o_te','o_rbt','o_rbc','o_ol','x_db','x_dl','x_lb','ov'];rf=['uts','ucs','mts','mtx','mcs','mcx','nts','ncs','ntg','nca']
qf=['q_ypa','q_cmp','q_att','q_epa','q_n','newqb'];gf=['sp','total_line','imp','hm','rest','week','wd','tp','ind']
for p in('WR','TE','RB'):d['is'+p]=(d.position==p)*1
pd.to_pickle((d,dict(pf=pf,tf=tf,df=df,of=of,rf=rf,qf=qf,gf=gf)),f'/tmp/sharp/f_{OUT}.pkl');print(d.shape,d[['uts','q_ypa','wd','dT_ypa']].notna().mean().round(3).to_dict(),'weeks 2026',d[d.season==2026].week.max())
