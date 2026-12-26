import re
s=open('allbet.py').read(); exec(s[:s.index("info={}")]); s=open('allbet.py').read(); exec(s[s.index("def nbq"):s.index("for mk in sorted")]) if False else None
from collections import defaultdict
P=pd.concat([pd.read_parquet(f'p{y}.parquet',columns=['game_id','season','season_type','game_date','athlete_id','athlete_display_name','team_abbreviation','opponent_team_abbreviation','minutes','rebounds','athlete_position_abbreviation']) for y in range(2023,2028)]); P=P[P.season_type.isin([2,3])]
for c in('minutes','rebounds'): P[c]=pd.to_numeric(P[c],errors='coerce').fillna(0)
P=P[P.minutes>0].sort_values(['game_date','game_id']); h=defaultdict(list); R=[]
for r in P.itertuples():
    k=(r.athlete_id,r.season); q=h[k]
    if len(q)>=10:
        z=np.array(q[-20:],float); rb,mn=z[:,0],z[:,1]; m=rb.mean(); vr=rb.var(ddof=1)/max(m,.5); R.append((str(r.game_id),r.athlete_id,m,rb[-3:].mean(),rb[-5:].mean(),vr,mn.std(),rb[-1],np.mean(rb>=1.5*m),rb.max()))
    q.append((r.rebounds,r.minutes))
R=pd.DataFrame(R,columns='gid aid m20 m3 m5 vr msd last big mx'.split()); R['z']=R.vr/ R.vr.median()
D=pd.read_pickle('D.pkl')[['gid','aid','k','pl','tm','athlete_position_abbreviation']]; D['gid']=D.gid.astype(str); Z=pd.read_pickle('Z.pkl'); Z=Z[Z.mkt=='Rebounds'].copy(); Z['gid']=Z.gid.astype(str); Z=Z.merge(D,on=['gid','k']).merge(R,on=['gid','aid']); Z['e']=Z.fu-Z.beu; print(len(Z),Z.s.value_counts().to_dict())
# streaky = how much bigger the swings are than a normal player's at the same average
Z['st']=Z.groupby('s').vr.rank(pct=True); E=Z[Z.e>.02]
print('MODEL UNDERS 2%+'); rep('all',E,'under')
for l,k in(('steadiest third',E.st<.333),('middle',E.st.between(.333,.667)),('streakiest third',E.st>.667),('streakiest 10%',E.st>.9),('minutes steady',E.msd<=E.msd.quantile(.33)),('minutes jumpy',E.msd>=E.msd.quantile(.67))): rep('  '+l,E[k],'under')
for l,k in(('hot: last 3 avg 30%+ above usual',E.m3>=1.3*E.m20),('cold: last 3 30%+ below',E.m3<=.7*E.m20),('hot last 3 but line above avg',(E.m3>=1.3*E.m20)&(E.line>E.m20)),('last 5 all-in above line',E.m5>E.line),('last 5 below line',E.m5<=E.line)): rep('  '+l,E[k],'under')
sm=E[E.line<=4.5]; print('LINES 2.5-4.5'); rep('  all',sm,'under'); rep('  streaky third',sm[sm.st>.667],'under'); rep('  steady third',sm[sm.st<.333],'under')
print('NO MODEL, every under'); 
for l,k in(('steady',Z.st<.333),('streaky',Z.st>.667),('hot',Z.m3>=1.3*Z.m20),('cold',Z.m3<=.7*Z.m20)): rep('  '+l+' under',Z[k],'under'); rep('  '+l+' over',Z[k],'over')
# forwards vs teams that miss many 3s, by position
M=pd.read_pickle('M.pkl')[['gid','aid','o3','reb','simple','sea','em']]; M['gid']=M.gid.astype(str); pos=P.drop_duplicates('athlete_id',keep='last').set_index('athlete_id').athlete_position_abbreviation; M['pos']=M.aid.map(pos).map({'C':'Center','PF':'Forward','SF':'Forward','F':'Forward','G':'Guard','PG':'Guard','SG':'Guard'}); M['hi']=M.groupby('sea').o3.rank(pct=True); M['d']=M.reb-M.simple; q=M[M.em>=20]
print('rebounds vs expected (all games 20+ min players)'); print(q.groupby(['pos',pd.cut(q.hi,[0,.33,.67,1],labels=['few 3s','mid','many 3s'])]).d.agg(['mean','size']).round(2).unstack(1))
F=Z.merge(M[['gid','aid','hi','pos']],on=['gid','aid']); 
for l,k in(('forwards vs many-3s teams',(F.pos=='Forward')&(F.hi>.67)),('forwards vs few-3s teams',(F.pos=='Forward')&(F.hi<.33)),('centers vs many',(F.pos=='Center')&(F.hi>.67)),('guards vs many',(F.pos=='Guard')&(F.hi>.67))): rep(' every under: '+l,F[k],'under'); rep('   model under 2%+',F[k&(F.e>.02)],'under')
j=P[(P.athlete_display_name.str.contains('Derrick Jones'))&(P.season==2027)]; print('DJJ season',len(j),j.rebounds.mean().round(2),j.minutes.mean().round(1),'last 12',j.rebounds.tail(12).astype(int).tolist(),'5+ in',int((j.rebounds>=5).sum())); a=P[P.athlete_display_name.str.contains('Derrick Jones')]; print('vs GS',a[a.opponent_team_abbreviation=='GS'][['game_date','rebounds','minutes']].tail(8).values.tolist()); r=R[R.aid==j.athlete_id.iloc[0]].tail(1); print('streak index pct',round((R.vr<r.vr.iloc[0]).mean(),2),r.vr.round(2).tolist())
