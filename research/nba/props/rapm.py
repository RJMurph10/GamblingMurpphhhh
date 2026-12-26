import pandas as pd,numpy as np,sys
from collections import defaultdict
from scipy.linalg import cho_factor,cho_solve
G='/home/claude/gs/'; K=[f'h{i}' for i in range(5)]+[f'a{i}' for i in range(5)]
st=pd.concat([pd.read_parquet(f'st{y}.parquet') for y in range(2023,2028)]); st['gid']=st.gid.astype(str)
P=pd.concat([pd.read_parquet(G+f'p{y}.parquet') for y in range(2023,2028)]); P=P[P.season_type.isin([2,3])].copy(); P['gid']=P.game_id.astype(str)
num='minutes points field_goals_made field_goals_attempted three_point_field_goals_made free_throws_made free_throws_attempted offensive_rebounds defensive_rebounds assists steals blocks turnovers fouls'.split()
for c in num: P[c]=pd.to_numeric(P[c],errors='coerce').fillna(0)
P=P[P.minutes>0]; P['dt']=pd.to_datetime(P.game_date)
# box score value per 48 (standard game score weights, less league average below)
P['gs']=P.points+.4*P.field_goals_made-.7*P.field_goals_attempted-.4*(P.free_throws_attempted-P.free_throws_made)+.7*P.offensive_rebounds+.3*P.defensive_rebounds+P.steals+.7*P.assists+.7*P.blocks-.4*P.fouls-P.turnovers
D=pd.read_pickle(G+'D.pkl')[['gid','aid','em','mh']]; D['gid']=D.gid.astype(str); D['mp']=D.mh.fillna(D.em); mp={(g,a):m for g,a,m in zip(D.gid,D.aid,D.mp)}
ids={a:i for i,a in enumerate(sorted(P.athlete_id.unique()))}; n=len(ids); print('players',n)
st=st[st[K].isin(list(ids)).all(axis=1)]; ix=np.vectorize(ids.get)(st[K].to_numpy()); st=st[['gid','sec','mar']].reset_index(drop=True); loc=defaultdict(list)
for i,g in enumerate(st.gid): loc[g].append(i)
sec=st.sec.to_numpy(float); mar=st.mar.to_numpy(float); sg=np.r_[np.ones(5),-np.ones(5)]
lams=[40000,100000]; dec=[.9975,.99]  # per day
A={d:np.zeros((n,n)) for d in dec}; B={d:np.zeros(n) for d in dec}; gs=np.zeros(n); gm=np.zeros(n); lg=[0.,0.]; HC=2.3/2880
hist=defaultdict(list); out=[]; prev=None
for dt,day in P.groupby('dt',sort=True):
    gap=1 if prev is None else min((dt-prev).days,40); prev=dt
    for d in dec: A[d]*=d**gap; B[d]*=d**gap
    gs*=.995**gap; gm*=.995**gap; lg[0]*=.995**gap; lg[1]*=.995**gap
    if lg[1]>5000:
        av=lg[0]/lg[1]; box=(gs+av*150)/(gm+150)-av; pr=box*48*.45     # box prior, points per 48 on the floor
        act=np.where(gm>1)[0]; R={}
        for d in dec:
            S=A[d][np.ix_(act,act)]
            for l in lams:
                for pn in(0,1):
                    p0=pr[act]*pn; r=np.zeros(n)-1.; r[act]=p0+cho_solve(cho_factor(S+l*np.eye(len(act))),B[d][act]-S@p0); R[(d,l,pn)]=r
    for g,x in day.groupby('gid',sort=False):
        H=x[x.home_away=='home']; W=x[x.home_away=='away']
        if len(H)<5 or len(W)<5: continue
        if lg[1]>5000:
            row=[g,dt]
            for mode in('knows','usual'):
                v={}
                for sd,q in((1,H),(-1,W)):
                    t=q.team_id.iloc[0]
                    if mode=='knows': m={ids[a]:mp.get((g,a),6.) for a in q.athlete_id}
                    else:
                        h=hist[(t,q.season.iloc[0])][-10:]
                        m=defaultdict(float)
                        for z in h:
                            for a,k in z.items(): m[a]+=k/max(len(h),1)
                        if not m: m={ids[a]:mp.get((g,a),6.) for a in q.athlete_id}
                    s=sum(m.values())/240
                    for k,r in R.items(): v[k]=v.get(k,0)+sd*sum(r[i]*w for i,w in m.items())/s/48
                    v['box']=v.get('box',0)+sd*sum(pr[i]*w for i,w in m.items())/s/48
                row+=list(v.values()); names=[f'{mode}_{k}' for k in v]
                if mode=='knows': N1=names
            out.append(row); N=N1+names
    for g,x in day.groupby('gid',sort=False):
        I=np.array([ids[a] for a in x.athlete_id]); gs[I]+=x.gs.to_numpy(); gm[I]+=x.minutes.to_numpy(); lg[0]+=x.gs.sum(); lg[1]+=x.minutes.sum()
        for t,q in x.groupby('team_id'): hist[(t,q.season.iloc[0])].append({ids[a]:m for a,m in zip(q.athlete_id,q.minutes)})
        for i in loc.get(g,[]):
            j=ix[i]; o=np.outer(sg,sg)*sec[i]; y=(mar[i]-HC*sec[i])*2880
            for d in dec: A[d][np.ix_(j,j)]+=o; B[d][j]+=sg*y
O=pd.DataFrame(out,columns=['gid','dt']+N); O.to_pickle('rapm.pkl'); print(O.shape)
nm=P.drop_duplicates('athlete_id',keep='last').set_index('athlete_id').athlete_display_name; r=R[(.9975,40000,1)]; best=sorted(((r[i],nm[a],gm[i]) for a,i in ids.items() if gm[i]>500),reverse=True)[:12]; print([(b[1],round(b[0],1)) for b in best])
