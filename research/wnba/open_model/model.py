import pandas as pd,numpy as np,collections,warnings; warnings.filterwarnings('ignore')
from sklearn.linear_model import Ridge,LinearRegression; from sklearn.preprocessing import StandardScaler; from sklearn.pipeline import make_pipeline
L=pd.read_pickle('/home/claude/wn/L18.pkl'); print(list(L.columns),L.shape); L['gid']=L.gid.astype(str)
for c in('os','cs','ot','ct','hs','as_'): L[c]=pd.to_numeric(L[c],errors='coerce')
P=pd.concat([pd.read_parquet(f'/home/claude/wn/p{y}.parquet') for y in range(2018,2027)],ignore_index=True); n=lambda c:pd.to_numeric(P[c],errors='coerce').fillna(0); P['gid']=P.game_id.astype(str); P['m']=n('minutes')
for a,b in dict(pts='points',fga='field_goals_attempted',fgm='field_goals_made',a3='three_point_field_goals_attempted',m3='three_point_field_goals_made',fta='free_throws_attempted',ftm='free_throws_made',orb='offensive_rebounds',drb='defensive_rebounds',tov='turnovers',ast='assists').items(): P[a]=n(b)
T=P.groupby(['gid','team_abbreviation'])[['pts','fga','fgm','a3','m3','fta','ftm','orb','drb','tov','ast','m']].sum(); T['pos']=T.fga+.44*T.fta-T.orb+T.tov
Pm={k:dict(zip(v.athlete_id,zip(v.m,v.pts-.9*(v.fga-v.fgm)-.5*(v.fta-v.ftm)+.8*v.orb+.35*v.drb+.6*v.ast-1.1*v.tov))) for k,v in P[P.m>0].groupby(['gid','team_abbreviation'])}
L=L.dropna(subset=['hs','as_']).sort_values('date').reset_index(drop=True); hs=np.sign((L.cs*(L.hs-L.as_)).mean()); L['csm']=L.cs*hs; L['osm']=L.os*hs; print('sign',hs)  # expected home margin
L['mar']=L.hs-L.as_; L['tt']=L.hs+L.as_; L['dt']=pd.to_datetime(L.date,utc=True).dt.tz_convert('America/New_York').dt.normalize()
def st(g,t,o):
    try: a,b=T.loc[(g,t)],T.loc[(g,o)]
    except KeyError: return None
    ps=(a.pos+b.pos)/2; ot=a.m/200 if a.m>150 else 1
    return dict(eff=a.pts/ps*100,pace=ps/ot,x=100*(( (a.fga-a.a3)*.49*2+a.a3*.337*3+a.fta*.79))/ps,sh=(a.fgm+.5*a.m3)/a.fga,orb=a.orb/(a.orb+b.drb),tov=a.tov/ps,ft=a.fta/a.fga,a3=a.a3/a.fga)
K=['eff','pace','x','sh','orb','tov','ft','a3']; CF={k:(s,c) for k,s,c in(('eff',.05,.55),('pace',.07,.6),('x',.05,.6),('sh',.03,.5),('orb',.05,.6),('tov',.05,.5),('ft',.05,.5),('a3',.07,.7))}
O=collections.defaultdict(float);D=collections.defaultdict(float);lg=dict(eff=100,pace=80,x=100,sh=.49,orb=.27,tov=.17,ft=.25,a3=.3);hc=dict.fromkeys(K,0.);last={}
MK=collections.defaultdict(float);MT=collections.defaultdict(float);mh=2.5;mt=163.;lastd={};H=collections.defaultdict(list);rate=collections.defaultdict(lambda:[0.,0.]);cnt=collections.Counter(); F=[]
for r in L.itertuples():
    s=r.s; f={}
    for t in(r.h,r.a):
        if last.get(t)!=s:
            for k in K: O[t,k]*=CF[k][1];D[t,k]*=CF[k][1]
            MK[t]*=.6;MT[t]*=.4;last[t]=s
    for k in K:
        ph,pa=lg[k]+hc[k]+O[r.h,k]+D[r.a,k],lg[k]-hc[k]+O[r.a,k]+D[r.h,k]; f['d_'+k]=ph-pa;f['s_'+k]=ph+pa;f['_'+k]=(ph,pa)
    f['mk']=mh+MK[r.h]-MK[r.a]; f['mt']=mt+MT[r.h]+MT[r.a]
    for t,p in((r.h,'h'),(r.a,'a')):
        f[p+'r']=min(6,(r.dt-lastd[t]).days) if t in lastd else 6; z=H[t,s][-8:]; tot=collections.defaultdict(float);c=collections.Counter()
        for g in z:
            for a,(m,v) in Pm.get((g,t),{}).items(): tot[a]+=m;c[a]+=1
        reg={a:tot[a]/c[a] for a in tot if c[a]>=max(2,.4*len(z)) and tot[a]/c[a]>=12}; now=Pm.get((r.gid,t),{}); prev=Pm.get((z[-1],t),{}) if z else {}
        val=lambda a:reg[a]*(rate[a][1]/(rate[a][0]+200)-.12*rate[a][0]/(rate[a][0]+200)*0)
        f[p+'mk']=sum(val(a) for a in reg if a not in prev);f[p+'mn']=sum(val(a) for a in reg if a not in now)
    f['gn']=min(cnt[r.h,s],cnt[r.a,s]); F.append(f)
    x,y=st(r.gid,r.h,r.a),st(r.gid,r.a,r.h)
    if x:
        for k in K:
            for q,p,o,d,sg in((x[k],f['_'+k][0],r.h,r.a,1),(y[k],f['_'+k][1],r.a,r.h,-1)):
                e=q-p; O[o,k]+=CF[k][0]*e;D[d,k]+=CF[k][0]*e; lg[k]+=.004*e;hc[k]+=.002*sg*e
    if r.csm==r.csm: e=r.csm-f['mk'];MK[r.h]+=.15*e;MK[r.a]-=.15*e;mh+=.003*e
    if r.ct==r.ct: e=r.ct-f['mt'];MT[r.h]+=.12*e;MT[r.a]+=.12*e;mt+=.02*e
    for t in(r.h,r.a):
        lastd[t]=r.dt;H[t,s].append(r.gid);cnt[t,s]+=1
        for a,(m,v) in Pm.get((r.gid,t),{}).items(): q=rate[a];q[0]=q[0]*.98+m;q[1]=q[1]*.98+v
f=pd.DataFrame(F).drop(columns=['_'+k for k in K]); L=pd.concat([L,f],axis=1)
L['d_out']=L.amk-L.hmk;L['s_out']=L.amk+L.hmk;L['d_now']=L.amn-L.hmn;L['s_now']=L.amn+L.hmn;L['b2h']=(L.hr==1)*1.;L['b2a']=(L.ar==1)*1.;L['pe']=L.s_pace*L.s_eff/200
MA=['d_eff','d_x','d_sh','d_orb','d_tov','d_ft','mk','d_out','b2h','b2a'];TO=['s_pace','s_eff','s_x','pe','s_a3','s_orb','s_ft','mt','s_out','b2h','b2a']
SETS={'margin':[('stats only',[c for c in MA if c!='mk']),('market memory only',['mk']),('all, open info',MA),('all, tonight lineup',MA+['d_now'])],'total':[('stats only',[c for c in TO if c!='mt']),('market memory only',['mt']),('all, open info',TO),('all, tonight lineup',TO+['s_now'])]}
u=lambda d:np.where(d>0,1/1.1,np.where(d<0,-1.,0.))
def rep(l,p,s): 
    p=pd.Series(p,index=s.index); 
    if len(p)<25: print('     ',l,'n',len(p)); return
    b=p.groupby(s).sum(); print(f"      {l:26} {(p>0).sum()}-{(p<0).sum()} {p.sum():+.1f}u {100*p.mean():+.1f}% t{p.mean()/p.std()*len(p)**.5:+.1f} up {(b>0).sum()}/{len(b)} "+' '.join(f'{k%100}:{v:+.0f}' for k,v in b.items()))
for tg,y,o,c in(('margin','mar','osm','csm'),('total','tt','ot','ct')):
    print('\n==',tg)
    for nm,cols in SETS[tg]:
        p=pd.Series(np.nan,L.index)
        for s in range(2020,2027):
            tr=L[(L.s<s)&(L.gn>=4)&L[cols+[y]].notna().all(axis=1)];te=L[(L.s==s)&L[cols].notna().all(axis=1)]; p[te.index]=make_pipeline(StandardScaler(),Ridge(alpha=30)).fit(tr[cols],tr[y]).predict(te[cols])
        L['p_'+tg+nm]=p; q=L[p.notna()&L[o].notna()&(L.gn>=3)&(L.s>=2024)];z=L[p.notna()&L[c].notna()&(L.gn>=3)]; rm=lambda a,b:round(((a-b)**2).mean()**.5,3)
        print(f'  {nm}: miss {rm(q["p_"+tg+nm],q[y])} vs opener {rm(q[o],q[y])} close {rm(q[c],q[y])} ; weight beyond opener',end=' ')
        X=np.c_[np.ones(len(q)),q[o],q['p_'+tg+nm]-q[o]];b,*_=np.linalg.lstsq(X,q[y],rcond=None);e=q[y]-X@b;se=(np.linalg.inv(X.T@X)[2,2]*e.var())**.5;print(round(b[2],2),'t',round(b[2]/se,1))
        for ln,w in(('open',q),('close',z)):
            col=o if ln=='open' else c; d=w['p_'+tg+nm]-w[col]
            for th in(1.5,2.5,4): k=d.abs()>=th; rep(f'{ln} {th}+ off',u((w[y]-w[col])[k]*np.sign(d[k])),w.s[k])
            if ln=='open' and nm=='all, open info': k=d.abs()>=2.5; mv=(w[c]-w[o])[k]*np.sign(d[k]); print('        line moved our way',round((mv>0).mean(),2),'against',round((mv<0).mean(),2)); [rep(f'  2.5+ {a}',u((w[y]-w[col])[k&m]*np.sign(d[k&m])),w.s[k&m]) for a,m in(('up side',d>0),('down side',d<0))]
L.to_pickle('L.pkl')
