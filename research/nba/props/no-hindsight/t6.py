from grade import *; import json,subprocess; from hoops import nm
LS=pd.read_pickle('LS.pkl'); K=pd.read_pickle('N_known.pkl'); x=walk(LS,K,['Rebounds','Blocks'],('2023-24','2024-25','2025-26','2026-27')); u=x[x.side=='under']
P=u[u.e>.01].copy(); print('REB + BLOCK UNDERS, openers, no hindsight, each market a separate bet')
for a,b in((.05,1),(.03,.05),(.01,.03),(.03,1),(.01,1)): rep(f'  edge {a}-{b}',P[(P.e>a)&(P.e<=b)])
for m,q in P.groupby('mkt'):
    for a,b in((.03,1),(.01,.03),(.01,1)): rep(f'  {m} {a}-{b}',q[(q.e>a)&(q.e<=b)])
print('ROBUSTNESS rebounds 1%+'); q=P[P.mkt=='Rebounds']
for l,m in(('line<4',q.line<4),('4-7',q.line.between(4,7)),('7+',q.line>7),('nobody out',q.outm==0),('someone out',q.outm>0),('big',q.posn<=1),('wing/guard',q.posn>1),('plus price',q.u>=100),('-110 to -160',q.u<=-110)): rep('   '+l,q[m])
S=[]
for s in ORD[1:]:
    j=json.loads(subprocess.run(['git','-C','/home/claude/cfbccg','show',f'origin/props-site:nba/reb-stars-{s}.json'],capture_output=True,text=True).stdout); r=j if isinstance(j,list) else j.get('picks') or j.get('rows') or j; 
    if s==ORD[1]: print(type(j), list(j)[:8] if isinstance(j,dict) else '', str(r)[:300])
    for z in r: 
        z=z if isinstance(z,list) else list(z.values()); S.append((s,str(z[1]),nm(z[3]),*z[5:10]))
S=pd.DataFrame(S,columns=['s','gid','k','line','px','pr','reb','res']); m=S.drop(columns='s').merge(u[u.mkt=='Rebounds'][['gid','k','s','e','p','win','be','u']],on=['gid','k']); print('site star unders matched',len(m),'of',len(S)); rep(' all star unders',m); rep(' model agrees 1%+',m[m.e>.01]); rep(' model lukewarm 0-1%',m[(m.e>0)&(m.e<=.01)]); rep(' model disagrees',m[m.e<=0])
key=set(zip(S.gid,S.k)); q=q.assign(st=[z in key for z in zip(q.gid,q.k)]); rep(' model picks not on the star list',q[~q.st])
