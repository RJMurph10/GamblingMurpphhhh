import sys;sys.path.insert(0,'/home/claude/nbaprops/scripts/nfl/quarters')
import quarters as Q,pandas as pd,numpy as np
d=Q.Data('/tmp/q/site','/tmp/q/cache',2026);B=pd.read_pickle('/tmp/q/B26.pkl');A=pd.read_pickle('/tmp/q/nfr.pkl');A=A[(A.season==2025)&(A.book=='ESPN BET')&A.o.notna()&A.u.notna()].copy();A['per']=A.per.map({'q1':'1','h1':'h1'});A['s']=A.k.map({'pass':'py','rush':'ry','rec':'cy'});A['day']='2025-10-01'
Z=pd.concat([A[['day','game','id','s','per','when','book','line','o','u','act']],B]).reset_index(drop=True);out=[]
for s in sys.argv[1:]:
    X=d.table(s);X=X[X.old==0].set_index(['game_id','id'])
    for a,b in(('2025-08-01','2026-03-01'),('2026-11-12','2026-12-03'),('2026-12-03','2027-01-01')):
        z=Z[(Z.s==s)&(Z.day>=a)&(Z.day<b)];z=z[[k in X.index for k in zip(z.game,z.id)]]
        if not len(z): continue
        m=Q.Model(d,s,a)
        for p,g in z.groupby('per'): out.append(g.assign(p=m.over(X.loc[list(zip(g.game,g.id))].reset_index(),p,g.line.values)))
        print(s,a,len(z),flush=True)
pd.concat(out).to_pickle(f'/tmp/q/live_{"".join(sys.argv[1:])}.pkl')
