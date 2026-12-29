import pandas as pd,numpy as np; from sklearn.ensemble import HistGradientBoostingClassifier as H
S=pd.read_pickle('S.pkl'); F=S[~S.ft].copy(); F['r']=np.hypot(41.75-F.x.abs(),F.y); F['ang']=np.degrees(np.arctan2(F.y.abs(),41.75-F.x.abs())); F['d']=F.dist.where(F.dist.between(0,40),F.r); C=['r','ang','d','three','lay','jump']; F[C]=F[C].astype(float); out=[]
for y in range(2021,2027):
    tr=F[F.s<y] if y>2021 else F[F.s==2021]; m=H(max_depth=4,learning_rate=.06,max_iter=120,min_samples_leaf=300).fit(tr[C],tr.made); q=F[F.s==y].copy(); q['p']=m.predict_proba(q[C])[:,1]; out.append(q); print(y,'make',round(q.made.mean(),3),'expected',round(q.p.mean(),3))
F=pd.concat(out); v=np.where(F.three==1,3,2); F['xp']=F.p*v; F['pt']=F.made*v; F['rim']=(F.r<=5)*1.; F['x3']=F.three*F.p*3; F['m3']=F.three*F.made*3
g=F.groupby(['gid','tid']).agg(xp=('xp','sum'),pt=('pt','sum'),rim=('rim','mean'),n=('xp','size'),x3=('x3','sum'),m3=('m3','sum')).reset_index(); g.to_pickle('XQ.pkl'); F.groupby(['gid','pid']).agg(xp=('xp','sum'),pt=('pt','sum'),n=('xp','size')).reset_index().to_pickle('XP.pkl'); print(g.describe().round(2).to_string())
