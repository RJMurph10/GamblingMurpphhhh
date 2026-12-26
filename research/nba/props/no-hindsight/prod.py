import sys; sys.path.insert(0,'/home/claude/nbaprops/scripts/nba-props'); import engine as e
from grade import *; p=e.load([f'p{y}.parquet' for y in range(2023,2028)]); w,D=e.history(p); y=p[['gid','aid','minutes','rebounds','assists','blocks','team_abbreviation','athlete_display_name']]; gl=pd.read_pickle('GL.pkl').drop_duplicates(['gid','tm']); D=D.merge(y,on=['gid','aid']).merge(gl,left_on=['gid','team_abbreviation'],right_on=['gid','tm'],how='left'); D['spr']=pd.to_numeric(D.so); D['tot']=pd.to_numeric(D.to); D=e.with_lines(D); D['k']=D.athlete_display_name.map(e.norm); print(len(D)); D=D[D.em>=8]; out=[]
a=D[D.season<2025]; g=a.gid.map(lambda z:int(z)%4)
for i in range(4): out.append(e.predict(e.fit(a[(g!=i)&(a.em>=12)]),a[g==i]))
for s in(2025,2026,2027): out.append(e.predict(e.fit(D[(D.season<s)&(D.em>=12)]),D[D.season==s]))
N=pd.concat(out).rename(columns={'proj_Rebounds':'n_Rebounds','proj_Assists':'n_Assists','proj_Blocks':'n_Blocks','rebounds':'a_Rebounds','assists':'a_Assists','blocks':'a_Blocks'}); N.to_pickle('N_prod.pkl')
LS=pd.read_pickle('LS.pkl'); x=walk(LS,N,['Rebounds','Blocks','Assists'],('2023-24','2024-25','2025-26','2026-27')); u=x[(x.side=='under')]
for m,q in u.groupby('mkt'): [rep(f'{m} {a}-{b}',q[(q.e>a)&(q.e<=b)]) for a,b in((.03,1),(.01,.03),(.01,1))]
q=u[u.mkt!='Assists']; [rep(f'REB+BLK {a}-{b}',q[(q.e>a)&(q.e<=b)]) for a,b in((.05,1),(.03,1),(.01,.03),(.01,1))]
for m in('Rebounds','Blocks','Assists'):
    t=table(LS,N,m); t=t[t.s!='2026-27']; al,z=weights(t); print(m,al,[round(float(c),4) for c in z])
q.to_pickle('PRODBETS.pkl')
