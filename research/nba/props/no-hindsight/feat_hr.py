from hoops import *; import json,bisect,glob
s=open('feat.py').read(); exec(s[s.index("P=load("):s.index("LH={}")].replace("RO=defaultdict(list); ","RO=[]; "))
HR=pd.read_pickle('HR.pkl')[['gid','at']].drop_duplicates(); TT=defaultdict(list)
for g,a in HR.itertuples(index=False): TT[g].append(a)
for (gd,g),x in P.groupby(['dt','gid'],sort=False):
    sea=x.season.iloc[0]; d=split(x)
    if g in TT:
        for a in TT[g]:
            t0=pd.Timestamp(a); i=bisect.bisect_right(RT,t0)-1
            if i<0 or (t0-RT[i]).days>2: continue
            for t,z in d.items():
                for md,ou in(('live',REP[i][1]),('known',set())):
                    for r in W.rows(gd,z['ids'],t,z['op'],sea,z['home'],md,out=ou): RO.append((g,sea,t,a+'|'+md)+r)
    play(W,gd,g,sea,d,E)
s=open('feat.py').read(); exec(s[s.index("Y=P[["):s.index("\nfor m,r in RO")])
D=pd.DataFrame(RO,columns=['gid','sea','team_id','at']+NAMES).merge(Y,on=['gid','aid']).merge(gi,on=['gid','tm'],how='left'); D['spr']=D.so; D['tot']=D.to; D['k']=D.pl.map(nm); D['imp']=D.tot/2+D.spr/2; D['aspr']=D.spr.abs(); D.to_pickle('F_hr.pkl'); print(D.shape)
from model import *
A=pd.read_pickle('F_known.pkl'); M=fit_all(A[(A.sea<2027)&(A.em>=12)]); N=predict(M,D[D.em>=8]); N['md']=N['at'].str.split('|').str[1]; N['at']=N['at'].str.split('|').str[0]; [N[N.md==m].to_pickle(f'N_hr_{m}.pkl') for m in('live','known')]
