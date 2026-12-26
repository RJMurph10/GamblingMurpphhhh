import sys; sys.path.insert(0,'/home/claude/hp'); from grade import *; from hoops import nm; from collections import defaultdict
from sklearn.ensemble import HistGradientBoostingRegressor as H
C=['attempts','completions','passing_yards','passing_tds','passing_interceptions','carries','rushing_yards','targets','receptions','receiving_yards','def_tackles_solo','def_tackles_with_assist','def_tackle_assists','receiving_air_yards','target_share','fg_made','pat_made','sacks_suffered']
P=pd.concat([pd.read_parquet(f's{y}.parquet') for y in range(2016,2027)]); 
for c in C: P[c]=pd.to_numeric(P[c],errors='coerce').fillna(0)
P=P[['player_id','player_display_name','position_group','position','season','week','team','opponent_team']+C].sort_values(['season','week']).reset_index(drop=True); g=pd.read_csv('../nfv/games.csv'); g=g[g.season>=2016]
R=[]
for t,o,s in(('home_team','away_team',1),('away_team','home_team',-1)): R.append(pd.DataFrame(dict(season=g.season,week=g.week,team=g[t],spr=s*g.spread_line,tot=g.total_line,home=float(s==1),dome=g.roof.isin(['dome','closed'])*1.,wind=g.wind.fillna(0),rest=g.home_rest if s==1 else g.away_rest,espn=g.espn)))
P=P.merge(pd.concat(R),on=['season','week','team'],how='left'); P['imp']=P.tot/2+P.spr/2
A=P[C].to_numpy(float); n=len(P); OUT=np.full((n,len(C)*3+3),np.nan); S={}; O=defaultdict(lambda:[np.zeros(len(C)),0.]); T=defaultdict(lambda:[np.zeros(len(C)),0.]); LG=[np.zeros(len(C)),0.]; po=P.position_group.fillna('X').to_numpy()
PID=P.player_id.to_numpy(); TM=P.team.to_numpy(); OP=P.opponent_team.to_numpy()
for (se,wk),ix in P.groupby(['season','week'],sort=True).groups.items():
    ix=np.asarray(ix); L=np.maximum(LG[0]/max(LG[1],1),1e-6)
    for i in ix:
        q=S.get(PID[i])
        if q and q[3]>=3:
            k=(OP[i],po[i]); o=O[k]; lp=O[('L',po[i])]; l=np.maximum(lp[0]/max(lp[1],1e-9),1e-6); of=(o[0]+l*4)/(o[1]+4)/l; OUT[i]=np.r_[q[0]/q[1],q[2]/q[4],of,q[3],q[5]!=TM[i],se-q[6]]
    for i in ix:
        q=S.setdefault(PID[i],[np.zeros(len(C)),0.,np.zeros(len(C)),0,0.,None,se]); d=.93 if q[6]==se else .6; q[0]=q[0]*d+A[i]; q[1]=q[1]*d+1; q[2]=q[2]*.65+A[i]; q[4]=q[4]*.65+1; q[3]+=1; q[5]=TM[i]; q[6]=se
    D=pd.DataFrame(A[ix],columns=C); D['o']=OP[ix]; D['p']=po[ix]
    for (o,p),x in D.groupby(['o','p']):
        v=x[C].sum().to_numpy()
        for k,dc in(((o,p),.9),(('L',p),.995)): z=O[k]; z[0]=z[0]*dc+v; z[1]=z[1]*dc+1
F=[f'v_{c}' for c in C]+[f'r_{c}' for c in C]+[f'o_{c}' for c in C]+['n','newtm','gap']; X=pd.concat([P,pd.DataFrame(OUT,columns=F)],axis=1); X['pg']=X.position_group.map({'QB':0,'RB':1,'WR':2,'TE':3}).fillna(4); G=['spr','tot','imp','home','dome','wind','rest','pg','n','newtm','gap']
MK={'Pass yds':(['passing_yards'],[0]),'Pass att':(['attempts'],[0]),'Completions':(['completions'],[0]),'Pass TDs':(['passing_tds'],[0]),'Interceptions':(['passing_interceptions'],[0]),'Carries':(['carries'],[0,1]),'Rush yds':(['rushing_yards'],[0,1,2]),'Rec yds':(['receiving_yards'],[1,2,3]),'Receptions':(['receptions'],[1,2,3]),'Rush+Rec yds':(['rushing_yards','receiving_yards'],[1,2]),'Pass+Rush yds':(['passing_yards','rushing_yards'],[0]),'Tackles+Ast':(['def_tackles_solo','def_tackles_with_assist','def_tackle_assists'],[4]),'Tackles':(['def_tackles_solo','def_tackles_with_assist'],[4])}
b=pd.read_pickle('/home/claude/parlay/legs.pkl'); b=b[(b.lg=='nfl')&b.o.notna()&b.u.notna()].copy(); b['k']=b.pl.map(nm); b['espn']=pd.to_numeric(b.gid); b=b.drop(columns=['proj','n','s','date'],errors='ignore'); X['k']=X.player_display_name.map(nm); res=[]
for mk,(cs,pg) in MK.items():
    y=X[cs].sum(axis=1).clip(lower=0); m=X.pg.isin(pg)&X.n.notna(); use=(X[[f'v_{c}' for c in cs]].sum(axis=1)>(.3*y[m].mean())); fe=G+[f for f in F[:-3] if (f[2:].startswith('def') or pg!=[4])]; N=pd.Series(np.nan,index=X.index)
    for s in(2024,2025,2026):
        tr=m&use&(X.season<s); te=m&(X.season==s); N[te]=H(loss='poisson',max_depth=4,learning_rate=.04,max_iter=200,min_samples_leaf=100,l2_regularization=10).fit(X.loc[tr,fe],y[tr]).predict(X.loc[te,fe])
    z=X.assign(proj=N,y0=y)[['espn','k','proj','y0','season','spr','position']]; w=b[b.mkt==mk].merge(z[z.proj.notna()],on=['espn','k']); w=w[(w.act!=w.line)&w.o.between(-180,160)&w.u.between(-180,160)].copy(); 
    if len(w)<100: print(mk,'few',len(w)); continue
    po_,pu=imp(w.o),imp(w.u); w['beo'],w['beu']=po_,pu; w['q']=pu/(pu+po_); w['y']=(w.act<w.line)*1.; w['zz']=(w.line-w.proj)/np.maximum(w.proj,.5)**.6; w['s']=w.season.astype(str); w['mkt']=mk; w['gid']=w.gid.astype(str)
    for s in('2025','2026'):
        tr=w[w.s<s]; te=w[w.s==s]; 
        if len(tr)<250 or len(te)<30: continue
        sd=tr.zz.std(); t=fit(np.c_[lg(tr.q),tr.zz/sd],tr.y.values); f=sig(np.c_[np.ones(len(te)),lg(te.q),te.zz/sd]@t); a=bets(te,f); res.append(a)
    print(mk,'n',len(w),'weights',t.round(2) if len(w)>400 else '')
A=pd.concat(res); A['s']='20'+A.s.str[-2:]; A.to_pickle('NFL.pkl')
for (m,s),q in A[A.e>.01].groupby(['mkt','side']): rep(f'{m} {s} 1%+',q)
for e in(.01,.03,.05): rep(f'ALL {e}+',A[A.e>e]); rep(f'ALL unders {e}+',A[(A.e>e)&(A.side=="under")])
