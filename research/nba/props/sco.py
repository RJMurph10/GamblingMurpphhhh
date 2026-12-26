import re
s0=open('all.py').read(); exec(s0[:s0.index("C={'Points'")]); from collections import defaultdict
COL=['points','field_goals_made','field_goals_attempted','three_point_field_goals_made','three_point_field_goals_attempted','free_throws_made','free_throws_attempted','rebounds','assists']
P=pd.concat([pd.read_parquet(f'p{y}.parquet',columns=['game_id','season','season_type','game_date','athlete_id','athlete_display_name','team_id','opponent_team_id','minutes','starter']+COL) for y in range(2023,2028)]); P=P[P.season_type.isin([2,3])]
for c in ['minutes']+COL: P[c]=pd.to_numeric(P[c],errors='coerce').fillna(0)
P=P[P.minutes>0].sort_values(['game_date','game_id']); P['gid']=P.game_id.astype(str); P['dt']=pd.to_datetime(P.game_date)
S={}; T=defaultdict(lambda:[np.zeros(6),0.]); L=[np.zeros(6),1e-9]; R=[]
# vectors: 2PA 2PM 3PA 3PM FTA FTM
for (dt,g),x in P.groupby(['dt','gid'],sort=False):
    V=np.c_[x.field_goals_attempted-x.three_point_field_goals_attempted,x.field_goals_made-x.three_point_field_goals_made,x.three_point_field_goals_attempted,x.three_point_field_goals_made,x.free_throws_attempted,x.free_throws_made].astype(float); mn=x.minutes.to_numpy(float); ids=x.athlete_id.to_numpy(); tm=x.team_id.to_numpy(); op=x.opponent_team_id.to_numpy(); lg_=L[0]/L[1] if L[1]>20 else np.array([54,29,35,12.6,22,17.2])
    p2,p3,pf=lg_[1]/lg_[0],lg_[3]/lg_[2],lg_[5]/lg_[4]
    for i,a in enumerate(ids):
        q=S.get(a)
        if q and q['n']>=5:
            v,m=q['v'],q['m']; r,rm=q['r'],q['rm']; f2=(v[1]+p2*120)/(v[0]+120); f3=(v[3]+p3*220)/(v[2]+220); ff=(v[5]+pf*60)/(v[4]+60); at=v[[0,2,4]]/m; ra=r[[0,2,4]]/rm; o=T[op[i]]; w=(o[0]+lg_*10)/(o[1]+10)/lg_
            xp=2*r[0]*f2+3*r[2]*f3+r[4]*ff; real=2*r[1]+3*r[3]+r[5]
            R.append((g,a,*at,*ra,f2,f3,ff,(real-xp)/rm*30,(r[3]-r[2]*f3)/rm*30,r[3]/max(r[2],1),*w,q['ls'],np.mean(q['p'][-3:]),np.std(q['p'][-15:]),np.std(q['a'][-15:]),np.mean(q['a'][-3:]),x.starter.iloc[i]))
    for i,a in enumerate(ids):
        q=S.setdefault(a,dict(n=0,v=np.zeros(6),m=1e-9,r=np.zeros(6),rm=1e-9,p=[],a=[],ls=0.)); q['n']+=1; q['v']=q['v']*.985+V[i]; q['m']=q['m']*.985+mn[i]; q['r']=q['r']*.8+V[i]; q['rm']=q['rm']*.8+mn[i]; q['p']=(q['p']+[2*V[i][1]+3*V[i][3]+V[i][5]])[-20:]; q['a']=(q['a']+[V[i][0]+V[i][2]])[-20:]; q['ls']=q['p'][-1]
    for t in np.unique(tm): k=tm==t; tot=V[k].sum(0); o=T[op[k][0]]; o[0]=o[0]*.96+tot; o[1]=o[1]*.96+1; L[0]=L[0]*.998+tot; L[1]=L[1]*.998+1
N=['a2','a3','af','ra2','ra3','raf','f2','f3','ff','luck','luck3','r3pct','o2a','o2m','o3a','o3m','ofa','ofm','lastp','p3g','psd','asd','a3g','st']; Q=pd.DataFrame(R,columns=['gid','aid']+N); Q['st']=Q.st.astype(float)
D=pd.read_pickle('D.pkl'); D['gid']=D.gid.astype(str); D=D.merge(Q,on=['gid','aid'],how='left'); gi=pd.read_pickle('/home/claude/multi/nba.pkl').drop_duplicates(['gid','tm'])[['gid','tm','tot']]; gi['gid']=gi.gid.astype(str); D=D.merge(gi,on=['gid','tm'],how='left'); D['imp']=D.tot/2+D.spr.fillna(0)/2*1.
print('implied check: corr of team implied with spr sign ok?',D[['imp','a_Points']].corr().iloc[0,1])
D['x2']=2*D.a2*D.f2*D.o2a; D['x3']=3*D.a3*D.f3*D.o3a; D['xf']=D.af*D.ff*D.ofa; D['xp']=(D.x2+D.x3+D.xf)*D.mh; D['x3m']=D.a3*D.f3*D.mh
FG=P[['gid','athlete_id','field_goals_made','three_point_field_goals_attempted','field_goals_attempted','free_throws_made']].rename(columns={'athlete_id':'aid'}); D=D.merge(FG,on=['gid','aid'],how='left')
F=N+['imp','tot','spr','mh','outm','outp','outa','posn','rest','ishome','xp','x3m','r_Points','f_Points','o_Points']; kw=dict(loss='poisson',max_depth=4,learning_rate=.05,max_iter=220,min_samples_leaf=300,l2_regularization=10)
for k in('Points','3-pointers'): D['n_'+k]=np.nan
for y in(2025,2026,2027):
    tr=D[(D.sea<y)&D.mh.notna()&(D.em>=12)&D.xp.notna()]; te=(D.sea==y)&D.xp.notna()
    for k in('Points','3-pointers'): D.loc[te,'n_'+k]=H(**kw).fit(tr[F],tr['a_'+k]).predict(D[te][F])
    if y==2025:   # out-of-fold for the first blend
        gk=tr.gid.map(hash)%4
        for k in('Points','3-pointers'):
            for i in range(4): D.loc[tr.index[gk==i],'n_'+k]=H(**kw).fit(tr[gk!=i][F],tr[gk!=i]['a_'+k]).predict(tr[gk==i][F])
q=D[(D.sea>=2025)&(D.em>=15)&D['n_Points'].notna()&D.q_Points.notna()]
for k in('Points','3-pointers'): print(k,'miss old',round(((q['q_'+k]-q['a_'+k])**2).mean()**.5,4),'new',round(((q['n_'+k]-q['a_'+k])**2).mean()**.5,4),{int(y):(round(((g['q_'+k]-g['a_'+k])**2).mean()**.5,3),round(((g['n_'+k]-g['a_'+k])**2).mean()**.5,3)) for y,g in q.groupby('sea')})
D.to_pickle('DS.pkl')
