import sys,numpy as np,pandas as pd;sys.path.insert(0,'/home/claude/nbaprops/scripts/nfl/projections');import project as p
p.FIRST=2024;W,S,P,I,G=p.load('/tmp/sharp/run/cache',2026);G=G[G.home_score.notna()]
a,F=p.table(W,S,I,G);W2=W.copy();i=(W2.season==2026)&(W2.week>=14);W2[p.V]=W2[p.V].astype(float);W2.loc[i,p.V]=W2.loc[i,p.V]*3+7;S2=S.copy();j=S2.game_id.str[:4].eq('2026')&(S2.game_id.str[5:7].astype(int)>=14);S2.loc[j,'offense_pct']=.5*S2.offense_pct+.01*(S2.offense_pct>0);G2=G.copy();k=(G2.season==2026)&(G2.week>=14);G2.loc[k,['home_score','away_score']]=99
b,_=p.table(W2,S2,I,G2);X=sorted({c for v in F.values() for c in v}|{'isWR','isTE','isRB'});key=['game_id','gsis_id'];m=a[a.season.eq(2026)&a.week.eq(14)][key+X].merge(b[key+X],on=key,suffixes=('','_2'))
bad=[c for c in X if not np.allclose(m[c].astype(float),m[c+'_2'].astype(float),equal_nan=True)];print(len(X),'columns,',len(m),'rows; changed by that week’s own results:',bad)
