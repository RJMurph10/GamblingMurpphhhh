import sys; sys.path.insert(0,'/home/claude/hp'); from grade import *; from hoops import nm; from collections import defaultdict
from sklearn.ensemble import HistGradientBoostingRegressor as H
b=pd.read_pickle('/home/claude/multi/nhl.pkl'); b=b[b.side=='under'].drop_duplicates(['gid','pl','mkt']).copy(); b['day']=pd.to_datetime(b.dt); ORD=['2023-24','2024-25','2025-26','2026-27']
A=b.pivot_table(index=['gid','day','s','pl','tm','opp','ishome'],columns='mkt',values='act').reset_index().sort_values('day').reset_index(drop=True); M=['Shots on goal','Points','Assists','Goals','Saves','Hits']; M=[m for m in M if m in A]; V=A[M].to_numpy(float); S={}; O=defaultdict(lambda:[np.zeros(len(M)),np.zeros(len(M))]); T=defaultdict(lambda:[np.zeros(len(M)),np.zeros(len(M))]); last={}; R=np.full((len(A),len(M)*4+3),np.nan); LG=np.zeros(len(M))+1e-6; LN_=np.zeros(len(M))+1e-6; PL=A.pl.to_numpy(); TM=A.tm.to_numpy(); OP=A.opp.to_numpy(); DY=A.day.to_numpy()
for g,ix in A.groupby('gid',sort=False).groups.items():
    ix=np.asarray(ix); l=LG/LN_
    for i in ix:
        q=S.get(PL[i]); 
        if q is not None:
            with np.errstate(all='ignore'): R[i]=np.r_[(q[0]+l*3)/(q[1]+3),(q[2]+l)/(q[3]+1),(O[OP[i]][0]+l*60)/(O[OP[i]][1]+60)/l,(T[TM[i]][0]+l*60)/(T[TM[i]][1]+60)/l,q[4],(DY[i]-last.get(TM[i],DY[i]))/np.timedelta64(1,'D'),(DY[i]-last.get(OP[i],DY[i]))/np.timedelta64(1,'D')]
    for i in ix:
        ok=~np.isnan(V[i]); v=np.nan_to_num(V[i]); q=S.setdefault(PL[i],[np.zeros(len(M)),np.zeros(len(M)),np.zeros(len(M)),np.zeros(len(M)),0]); q[0]=np.where(ok,q[0]*.97+v,q[0]); q[1]=np.where(ok,q[1]*.97+1,q[1]); q[2]=np.where(ok,q[2]*.8+v,q[2]); q[3]=np.where(ok,q[3]*.8+1,q[3]); q[4]+=1; LG+=v; LN_+=ok
        for z in(O[OP[i]],T[TM[i]]): z[0]=np.where(ok,z[0]*.995+v,z[0]); z[1]=np.where(ok,z[1]*.995+1,z[1])
    for i in ix: last[TM[i]]=DY[i]
F=[f'{a}{j}' for a in'vrot' for j in range(len(M))]+['n','rd','ord']; X=pd.concat([A[['gid','pl','s','ishome']],pd.DataFrame(R,columns=F)],axis=1); X['ishome']=X.ishome.astype(float); gg=b.drop_duplicates(['gid','pl'])[['gid','pl','spr','tot']]; X=X.merge(gg,on=['gid','pl'],how='left'); fe=F+['ishome']; res=[]
for mk in['Shots on goal','Points','Assists','Saves','Goals']:
    y=A[mk] if mk in A else None; N=pd.Series(np.nan,index=X.index); ok=y.notna()&(X.n>=5)
    for i,s in enumerate(ORD):
        te=ok&(X.s==s); tr=ok&X.s.isin(ORD[:i])
        if tr.sum()<900:
            tr=ok&X.s.isin(ORD[:i+1]); gk=X.gid.map(lambda z:int(z)%4)
            if tr.sum()<900: continue
            for k in range(4): N[tr&(gk==k)]=H(loss='poisson',max_depth=3,learning_rate=.04,max_iter=120,min_samples_leaf=100).fit(X.loc[tr&(gk!=k),fe],y[tr&(gk!=k)]).predict(X.loc[tr&(gk==k),fe]); 
            continue
        N[te]=H(loss='poisson',max_depth=3,learning_rate=.04,max_iter=120,min_samples_leaf=100).fit(X.loc[tr,fe],y[tr]).predict(X.loc[te,fe])
    w=b[b.mkt==mk][['gid','pl','s','line','o','u','act']].merge(X.assign(proj=N)[['gid','pl','proj']],on=['gid','pl']); w=w[w.proj.notna()&(w.act!=w.line)&w.o.between(-250,200)&w.u.between(-250,200)].copy(); w['beo'],w['beu']=imp(w.o),imp(w.u); w['q']=w.beu/(w.beu+w.beo); w['y']=(w.act<w.line)*1.; w['cv']=.1; w['mkt']=mk; w['gid']=w.gid.astype(str); print(mk,len(w),w.groupby('s').size().to_dict())
    for i,s in enumerate(ORD[1:],1):
        tr=w[w.s.isin(ORD[:i])]; te=w[w.s==s]
        if len(tr)<500 or len(te)<50: continue
        al,t=weights(tr); print('  ',s,np.round(t,2),'log loss book',round(ll(te.q,te.y),4),'ours',round(ll(chance(te,al,t),te.y),4)); res.append(bets(te,chance(te,al,t)))
Z=pd.concat(res); Z.to_pickle('NHL.pkl')
for (m,s),q in Z.groupby(['mkt','side']): 
    for e in(.01,.03): rep(f'{m} {s} {e}+',q[q.e>e])
