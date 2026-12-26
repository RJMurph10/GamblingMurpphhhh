import pandas as pd,numpy as np
from collections import defaultdict,deque
from sklearn.ensemble import HistGradientBoostingRegressor as H
exec(open('bet.py').read().split("for k in('full','noz','nomatch','simple','avg'):\n    w['f_'")[0])
# absent teammates, from games before this one
B=pd.read_pickle('M.pkl'); P=pd.concat([pd.read_parquet(f'p{y}.parquet',columns=['game_id','season','season_type','game_date','athlete_id','team_id','minutes','rebounds','starter']) for y in range(2023,2028)])
P=P[P.season_type.isin([2,3])]; P['minutes']=pd.to_numeric(P.minutes,errors='coerce').fillna(0); P['rebounds']=pd.to_numeric(P.rebounds,errors='coerce').fillna(0); P=P[P.minutes>0].sort_values(['game_date','game_id'])
h=defaultdict(lambda:deque(maxlen=10)); R=[]
for (gd,g,t),x in P.groupby(['game_date','game_id','team_id'],sort=False):
    k=(t,x.season.iloc[0]); q=h[k]; now=set(x.athlete_id); am=ar=0;nm_=nr=0.
    if len(q)>=3:
        al=defaultdict(list)
        for i,gm in enumerate(q):
            for a,(m,r) in gm.items(): al[a].append((i,m,r))
        for a,v in al.items():
            if a not in now and v[-1][0]>=len(q)-6 and len(v)>=.3*len(q):
                m=np.mean([z[1] for z in v]); r=np.mean([z[2] for z in v])
                if m>=15:
                    am+=m; ar+=r
                    if v[-1][0]>=len(q)-2: nm_+=m; nr+=r
    prev=q[-1] if q else {}
    for a,m,r,s in zip(x.athlete_id,x.minutes,x.rebounds,x.starter):
        l=[gm[a] for gm in q if a in gm]; R.append((str(g),a,am,ar,nm_,nr,prev.get(a,(np.nan,0))[0],np.mean([z[0] for z in l[-3:]]) if l else np.nan,np.mean([z[0] for z in l]) if l else np.nan,bool(s)))
    q.append({a:(m,r) for a,m,r in zip(x.athlete_id,x.minutes,x.rebounds)})
R=pd.DataFrame(R,columns='gid aid outm outr newm newr lastm m3 m10 starter'.split())
B=B.merge(R,on=['gid','aid']); gi=pd.read_pickle('/home/claude/multi/nba.pkl').drop_duplicates(['gid','tm'])[['gid','tm','ishome','spr','tot','rest','orest']]
B=B.merge(gi,on=['gid','tm'],how='left'); B['gid']=B.gid.astype(str)
for c in('ishome','spr','tot','rest','orest'): B[c]=pd.to_numeric(B[c],errors='coerce').astype(float)
B['rpm']=B.simple/B.em; B['fpm']=B.full/B.em; B['posn']=B.pos.map({'C':0,'PF':1,'F':1,'SF':2,'G':4,'SG':3,'PG':4}).fillna(2); B['aspr']=B.spr.abs()
F1=['em','ms','lastm','m3','m10','outm','newm','ishome','aspr','spr','rest','orest','posn','n']; F2=['full','simple','avg','rpm','fpm','o3','outr','newr','tot','posn','n','outm','newm','ishome','rest','spr']
B['mhat']=np.nan; 
for v in('v2','v2_nomatch','v2_noout','v2_knownmin'): B[v]=np.nan
kw=dict(max_depth=5,learning_rate=.05,max_iter=250,min_samples_leaf=150,l2_regularization=5)
for y in(2024,2025,2026,2027):
    tr=B[(B.sea<y)&(B.em>=12)]; te=B.sea==y
    m=H(**kw).fit(tr[F1],tr['min']); B.loc[te,'mhat']=m.predict(B[te][F1]); 
    # out-of-fold minutes for training rows
    mt=pd.Series(np.nan,index=tr.index); f=tr.gid.map(hash)%4
    for i in range(4): mt[f==i]=H(**kw).fit(tr[f!=i][F1],tr[f!=i]['min']).predict(tr[f==i][F1])
    for v,cols in(('v2',F2),('v2_nomatch',[c for c in F2 if c not in('full','fpm','o3')]),('v2_noout',[c for c in F2 if c not in('outr','newr','outm','newm')])):
        g=H(loss='poisson',**{**kw,'max_depth':4,'min_samples_leaf':300}).fit(tr[cols].assign(mh=mt),tr.reb); B.loc[te,v]=g.predict(B[te][cols].assign(mh=B[te].mhat))
    g=H(loss='poisson',**{**kw,'max_depth':4,'min_samples_leaf':300}).fit(tr[F2].assign(mh=tr['min']),tr.reb); B.loc[te,'v2_knownmin']=g.predict(B[te][F2].assign(mh=B[te]['min']))
q=B[(B.em>=15)&(B.sea>=2024)]; print('minutes RMSE old',((q.em-q['min'])**2).mean()**.5,'new',((q.mhat-q['min'])**2).mean()**.5); print('reb RMSE',{k:round(((q[k]-q.reb)**2).mean()**.5,4) for k in('simple','full','v2_noout','v2_nomatch','v2','v2_knownmin')}); B.to_pickle('B.pkl')
w=w.merge(B[['gid','aid','mhat','v2','v2_nomatch','v2_noout','v2_knownmin','outr','newr','outm','newm','o3']].rename(columns={'o3':'o3b'}),on=['gid','aid']); w=w[w.v2.notna()].copy(); SS=S[1:]
for k in('simple','v2_noout','v2_nomatch','v2','v2_knownmin'):
    w['q']=pun(w[k],w.line,w.ms*.8,w.em); w['f']=np.nan
    for i,s in enumerate(SS[1:],1):
        tr=w[w.s.isin(SS[:i])]; te=w.s==s; t=fit(np.c_[lg(tr.mk),lg(tr.q)],tr.y.values); w.loc[te,'f']=sig(np.c_[np.ones(te.sum()),lg(w[te].mk),lg(w[te].q)]@t)
    z=w[w.f.notna()].copy(); w['f_'+k]=w.f; print('\n'+k,'weights',t.round(2),'log loss alone',round(ll(z.q,z.y),4),'market',round(ll(z.mk,z.y),4),'blend',round(ll(z.f,z.y),4))
    for e in(0,.02,.04,.06): rep(f'  under edge>{e}',z[z.f-z.beu>e],'under')
    for e in(0,.02,.04): rep(f'  over  edge>{e}',z[1-z.f-z.beo>e],'over')
w.to_pickle('w2.pkl')
print('\nJokic tilt'); j=B[B.pl=='Nikola Jokic'].tail(8)[['gid','reb','min','em','mhat','simple','full','nomatch','v2']]; print(j.round(1).to_string())
z=w[w.s.isin(SS)]; big=z.line>=9.5; hi=z.groupby('s').o3b.transform(lambda a:a.rank(pct=True))>.67
rep('big line 9.5+ vs miss-lots-of-3s, under',z[big&hi],'under'); rep('big, others',z[big&~hi],'under'); rep('ALL unders',z,'under')
rep('top rebounder just out: over, teammates',z[z.newr>=7],'over'); rep('same, under',z[z.newr>=7],'under')
