import model; from hoops import *; from grade import *; import glob
W0='/home/claude/wn/'; P=load([W0+f'p{y}.parquet' for y in range(2021,2027)]); E=assists([W0+f'pb{y}.parquet' for y in range(2021,2027)]); W=Walk(); RO=defaultdict(list)
for (gd,g),x in P.groupby(['dt','gid'],sort=False):
    sea=x.season.iloc[0]; d=split(x)
    for t,z in d.items():
        for m in('actual','known'):
            for r in W.rows(gd,z['ids'],t,z['op'],sea,z['home'],m,here=set(z['ids'].tolist())): RO[m].append((g,sea,t)+r)
    play(W,gd,g,sea,d,E)
s=open('feat.py').read(); exec(s[s.index("Y=P[["):s.index("\ngi=")])
L=pd.read_pickle(W0+'L.pkl'); 
for c in('os','ot','cs','ct'): L[c]=pd.to_numeric(L[c],errors='coerce')
L['os']=L.os.fillna(L.cs); L['ot']=L.ot.fillna(L.ct); sg=1
gi=pd.concat([pd.DataFrame(dict(gid=L.gid,tm=L.h,spr=-L.os if (L.os*(L.hs-L.as_)).mean()<0 else L.os,tot=L.ot)),pd.DataFrame(dict(gid=L.gid,tm=L.a,spr=L.os if (L.os*(L.hs-L.as_)).mean()<0 else -L.os,tot=L.ot))]); gi['gid']=gi.gid.astype(str); gi=gi.drop_duplicates(['gid','tm'])
Z=pd.read_pickle(W0+'Z.pkl'); X=pd.read_pickle(W0+'X25.pkl'); LN=pd.concat([Z[Z.s!=2025][['s','gid','k','mkt','line','pr_over','pr_under']].rename(columns={'pr_over':'o','pr_under':'u'}),X[['s','gid','k','mkt','line','o','u']]]); LN['gid']=LN.gid.astype(str); LN['k']=LN.k.str.replace(' ',''); LN['s']='20'+LN.s.astype(str).str[-2:]
model.KM.update(min_samples_leaf=80); model.KS.update(min_samples_leaf=150); N_={}
Kn=pd.read_pickle('N_known.pkl'); LS=pd.read_pickle('LS.pkl')
for m,r in RO.items():
    D=pd.DataFrame(r,columns=['gid','sea','team_id']+NAMES).merge(Y,on=['gid','aid']).merge(gi,on=['gid','tm'],how='left'); D['k']=D.pl.map(nm); D['imp']=D.tot/2+D.spr/2; D['aspr']=D.spr.abs(); D=D[D.em>=8]; out=[]
    for y in(2024,2025,2026): out.append(model.predict(model.fit_all(D[(D.sea<y)&(D.em>=10)]),D[D.sea==y]))
    N=pd.concat(out); N_[m]=N; q=N[N.em>=15]; print(m,'matched spread',D.spr.notna().mean().round(2),{c:round(((q['n_'+c]-q['a_'+c])**2).mean()**.5,3) for c in model.MK},'min',round(((q.mh-q['min'])**2).mean()**.5,3))
    ln=LN.merge(N[['gid','k','aid']],on=['gid','k']).drop(columns='k'); res=[]
    for mk in CARD+['Blocks','Steals']:
        w=table(ln,N,mk)
        if len(w)<50: continue
        if m=='actual': nb=pd.read_pickle('N_actual.pkl')
        else: nb=Kn
        al,t=weights(table(LS,nb,mk)); res.append(bets(w.assign(mkt=mk),chance(w,al,t)))
    A=pd.concat(res); 
    for (mk,sd),g in A.groupby(['mkt','side']): rep(f' {m} {mk} {sd} 1%+',g[g.e>.01])
    for a in(.01,.02,.03,.05): rep(f' {m} REB UNDER {a}+',A[(A.mkt=='Rebounds')&(A.side=='under')&(A.e>a)])
    A.to_pickle(f'WN_{m}.pkl')
