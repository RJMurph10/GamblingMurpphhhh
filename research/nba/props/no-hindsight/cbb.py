import model; import hoops; from hoops import *; from grade import *
C='/home/claude/col/'; import os
P=load([f'c_{y}.parquet' for y in(2025,2026,2027)]); W=Walk(); RO=[]; b=pd.read_pickle(C+'cb.pkl'); want=set(b.gid.astype(str)); print('through',P.dt.max(),'prop games found',len(want&set(P.gid)))
for (gd,g),x in P.groupby(['dt','gid'],sort=False):
    sea=x.season.iloc[0]; d=split(x)
    for t,z in d.items():
        if len(z['ids'])>=5 and z['op'] in d: 
            for r in W.rows(gd,z['ids'],t,z['op'],sea,z['home'],'known'): RO.append((g,sea,t)+r)
    if len(d)==2: play(W,gd,g,sea,d,{})
s=open('feat.py').read(); exec(s[s.index("Y=P[["):s.index("\ngi=")]); D=pd.DataFrame(RO,columns=['gid','sea','team_id']+NAMES).merge(Y,on=['gid','aid']); D['spr']=D['aspr']=0.; D['tot']=145.; D['imp']=72.5; D['k']=D.pl.map(nm); D=D[D.em>=10]; print(D.shape)
tr=D[(D.sea<2027)]; M=model.fit_all(tr); N=model.predict(M,D[D.sea==2027]); print({c:round(((N['n_'+c]-N['a_'+c])**2).mean()**.5,3) for c in model.MK}); N.to_pickle('N_cbb.pkl')
b['gid']=b.gid.astype(str); b['k2']=b.pl.map(nm); print(b.k.value_counts().to_dict()); K=pd.read_pickle('N_known.pkl'); LS=pd.read_pickle('LS.pkl'); res=[]
for mk in b.k.unique():
    if 'n_'+mk not in N: continue
    al,t=weights(table(LS,K,mk)) if (LS.mkt==mk).any() else (0,[0,.8,.3]); w=b[b.k==mk][['gid','k2','line','o','u','bo','bu','act']].rename(columns={'k2':'k'}).merge(N[['gid','k','aid','em','ms','n_'+mk]].rename(columns={'n_'+mk:'proj'}),on=['gid','k']); w['s']='2026-27'; w['mkt']=mk; w['o']=w.o.fillna(w.bo); w['u']=w.u.fillna(w.bu); w=w[(w.act!=w.line)]; w['beo'],w['beu']=imp(w.o),imp(w.u); w['q']=np.where(w.u.notna()&w.o.notna(),w.beu/(w.beu+w.beo),np.where(w.o.notna(),1-w.beo/1.065,w.beu/1.065)); w=w[w.q.between(.2,.8)]; w['y']=(w.act<w.line)*1.; w['cv']=.8*w.ms/w.em; a=bets(w,chance(w,al,t)); res.append(a[a.p.notna()&a.be.notna()])
A=pd.concat(res); A=A[(np.where(A.side=='under',A.u,A.o)>=-180)&(np.where(A.side=='under',A.u,A.o)<=160)]; A.to_pickle('CBB.pkl')
for (m,s),q in A.groupby(['mkt','side']): rep(f'{m} {s} all',q); rep(f'{m} {s} 1%+',q[q.e>.01])
rep('ALL 1%+',A[A.e>.01]); rep('ALL 3%+',A[A.e>.03])
