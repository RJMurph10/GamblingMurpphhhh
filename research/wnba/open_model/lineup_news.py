import pandas as pd,numpy as np,collections,warnings; warnings.filterwarnings('ignore')
from sklearn.linear_model import Ridge,LinearRegression; from sklearn.preprocessing import StandardScaler; from sklearn.pipeline import make_pipeline
L=pd.read_pickle('/home/claude/wn/L18.pkl'); print(list(L.columns),L.shape); L['gid']=L.gid.astype(str)
for c in('os','cs','ot','ct','hs','as_'): L[c]=pd.to_numeric(L[c],errors='coerce')
P=pd.concat([pd.read_parquet(f'/home/claude/wn/p{y}.parquet') for y in range(2018,2027)],ignore_index=True); n=lambda c:pd.to_numeric(P[c],errors='coerce').fillna(0); P['gid']=P.game_id.astype(str); P['m']=n('minutes')
for a,b in dict(pts='points',fga='field_goals_attempted',fgm='field_goals_made',a3='three_point_field_goals_attempted',m3='three_point_field_goals_made',fta='free_throws_attempted',ftm='free_throws_made',orb='offensive_rebounds',drb='defensive_rebounds',tov='turnovers',ast='assists').items(): P[a]=n(b)
T=P.groupby(['gid','team_abbreviation'])[['pts','fga','fgm','a3','m3','fta','ftm','orb','drb','tov','ast','m']].sum(); T['pos']=T.fga+.44*T.fta-T.orb+T.tov
XQ=pd.read_pickle('/home/claude/wx/XQ.pkl'); tm=P[['team_id','team_abbreviation']].drop_duplicates(); XQ['ab']=XQ.tid.map(dict(zip(tm.team_id.astype(float),tm.team_abbreviation))); XQ=XQ.set_index(['gid','ab']); XQ=XQ[~XQ.index.duplicated()]
Pm={k:dict(zip(v.athlete_id,zip(v.m,v.pts-.9*(v.fga-v.fgm)-.5*(v.fta-v.ftm)+.8*v.orb+.35*v.drb+.6*v.ast-1.1*v.tov))) for k,v in P[P.m>0].groupby(['gid','team_abbreviation'])}
L=L.dropna(subset=['hs','as_']).sort_values('date').reset_index(drop=True); hs=np.sign((L.cs*(L.hs-L.as_)).mean()); L['csm']=L.cs*hs; L['osm']=L.os*hs; print('sign',hs)  # expected home margin
L['mar']=L.hs-L.as_; L['tt']=L.hs+L.as_; L['dt']=pd.to_datetime(L.date,utc=True).dt.tz_convert('America/New_York').dt.normalize()
def xq(g,t,o,a,ps):
    if (g,t) not in XQ.index: return dict(xq=np.nan,luck=np.nan,rim=np.nan)
    q=XQ.loc[(g,t)]; return dict(xq=(q.xp+.79*a.fta)/ps*100,luck=(q.pt-q.xp+a.ftm-.79*a.fta)/ps*100,rim=q.rim)
def st(g,t,o):
    try: a,b=T.loc[(g,t)],T.loc[(g,o)]
    except KeyError: return None
    ps=(a.pos+b.pos)/2; ot=a.m/200 if a.m>150 else 1
    return dict(eff=a.pts/ps*100,pace=ps/ot,x=100*(( (a.fga-a.a3)*.49*2+a.a3*.337*3+a.fta*.79))/ps,sh=(a.fgm+.5*a.m3)/a.fga,orb=a.orb/(a.orb+b.drb),tov=a.tov/ps,ft=a.fta/a.fga,a3=a.a3/a.fga,**xq(g,t,o,a,ps))
K=['eff','pace','x','sh','orb','tov','ft','a3','xq','luck','rim']; CF={k:(s,c) for k,s,c in(('eff',.05,.55),('pace',.07,.6),('x',.05,.6),('sh',.03,.5),('orb',.05,.6),('tov',.05,.5),('ft',.05,.5),('a3',.07,.7),('xq',.05,.6),('luck',.03,.5),('rim',.06,.6))}
O=collections.defaultdict(float);D=collections.defaultdict(float);lg=dict(eff=100,pace=80,x=100,sh=.49,orb=.27,tov=.17,ft=.25,a3=.3,xq=99,luck=0.,rim=.3);hc=dict.fromkeys(K,0.);last={}
MK=collections.defaultdict(float);MT=collections.defaultdict(float);mh=2.5;mt=163.;lastd={};H=collections.defaultdict(list);rate=collections.defaultdict(lambda:[0.,0.]);cnt=collections.Counter(); F=[]
OF=pd.concat([pd.read_parquet(f'/home/claude/wx/off{y}.parquet') for y in range(2021,2027)]); OF=OF.groupby(OF.game_id.astype(str)).official_id.apply(list).to_dict(); RF=collections.defaultdict(lambda:[0.,0.]); LO=dict(ATL=(33.7,-84.4),GS=(37.8,-122.4),NY=(40.7,-74),LV=(36.1,-115.2),DAL=(32.7,-97.1),IND=(39.8,-86.2),WSH=(38.9,-77),MIN=(45,-93.3),TOR=(43.6,-79.4),CON=(41.5,-72.1),CHI=(41.9,-87.6),LA=(34,-118.3),PHX=(33.4,-112.1),SEA=(47.6,-122.4),POR=(45.5,-122.7)); AT={}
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
    rr=[RF[x] for x in OF.get(r.gid,[])]; f['ref']=np.mean([q[0]/(q[1]+30) for q in rr]) if rr else 0.
    kmf=lambda t:(np.hypot((LO.get(AT.get((t,s),t),(0,0))[0]-LO.get(r.h,(0,0))[0])*69,(LO.get(AT.get((t,s),t),(0,0))[1]-LO.get(r.h,(0,0))[1])*54)/1000 if t in LO and r.h in LO else 0.); f['kmh'],f['kma']=kmf(r.h),kmf(r.a); AT[r.h,s]=r.h;AT[r.a,s]=r.h
    f['gn']=min(cnt[r.h,s],cnt[r.a,s]); F.append(f)
    x,y=st(r.gid,r.h,r.a),st(r.gid,r.a,r.h)
    if x:
        for k in K:
            for q,p,o,d,sg in((x[k],f['_'+k][0],r.h,r.a,1),(y[k],f['_'+k][1],r.a,r.h,-1)):
                if q!=q: continue
                e=q-p; O[o,k]+=CF[k][0]*e;D[d,k]+=CF[k][0]*e; lg[k]+=.004*e;hc[k]+=.002*sg*e
    for q in rr: q[0]=q[0]*.99+(r.hs+r.as_-(f['s_pace']*f['s_eff']/200));q[1]=q[1]*.99+1
    if r.csm==r.csm: e=r.csm-f['mk'];MK[r.h]+=.15*e;MK[r.a]-=.15*e;mh+=.003*e
    if r.ct==r.ct: e=r.ct-f['mt'];MT[r.h]+=.12*e;MT[r.a]+=.12*e;mt+=.02*e
    for t in(r.h,r.a):
        lastd[t]=r.dt;H[t,s].append(r.gid);cnt[t,s]+=1
        for a,(m,v) in Pm.get((r.gid,t),{}).items(): q=rate[a];q[0]=q[0]*.98+m;q[1]=q[1]*.98+v
f=pd.DataFrame(F).drop(columns=['_'+k for k in K]); L=pd.concat([L,f],axis=1)
L['d_out']=L.amk-L.hmk;L['s_out']=L.amk+L.hmk;L['d_now']=L.amn-L.hmn;L['s_now']=L.amn+L.hmn;L['b2h']=(L.hr==1)*1.;L['b2a']=(L.ar==1)*1.;L['pe']=L.s_pace*L.s_eff/200

L['pe']=L.s_pace*L.s_eff/200; L['px']=L.s_pace*L.s_xq/200
MA=['d_eff','d_x','d_sh','d_orb','d_tov','d_ft','mk','d_out','b2h','b2a']; TO=['s_pace','s_eff','s_x','pe','s_a3','s_orb','s_ft','mt','s_out','b2h','b2a']
def pred(cols,y,first=2023,since=2021,al=30):
    p=pd.Series(np.nan,L.index)
    for s in range(first,2027):
        tr=L[(L.s<s)&(L.s>=since)&(L.gn>=4)&L[cols+[y]].notna().all(axis=1)];te=L[(L.s==s)&L[cols].notna().all(axis=1)]; p[te.index]=make_pipeline(StandardScaler(),Ridge(alpha=al)).fit(tr[cols],tr[y]).predict(te[cols])
    return p
rm=lambda p,y,k:((p[k]-L[y][k])**2).mean()**.5
u=lambda d:np.where(d>0,1/1.1,np.where(d<0,-1.,0.))
def bet(p,y,o,th,k0):
    d=(p-L[o]); k=k0&d.abs().ge(th)&L[o].notna()&(L.s>=2024); w=pd.Series(u((L[y]-L[o])[k]*np.sign(d[k])),L.index[k]); b=w.groupby(L.s[k]).sum(); return f"{(w>0).sum()}-{(w<0).sum()} {w.sum():+.1f}u {100*w.mean():+.1f}% "+' '.join(f'{v:+.0f}' for v in b)
for tg,y,B0,o,c,ex in (('MARGIN','mar',MA,'osm','csm',{'shot quality':['d_xq'],'shooting luck':['d_luck'],'rim rate':['d_rim'],'travel':['kmh','kma'],'shot quality + luck':['d_xq','d_luck'],'lineup tonight':['d_now']}),('TOTAL','tt',TO,'ot','ct',{'shot quality':['s_xq','px'],'shooting luck':['s_luck'],'rim rate':['s_rim'],'travel':['kmh','kma'],'referees':['ref'],'shot quality + luck':['s_xq','px','s_luck'],'lineup tonight':['s_now'],'all shots + refs':['s_xq','px','s_luck','s_rim','ref']})):
    k=(L.s>=2023)&(L.gn>=3)&L[y].notna(); p0=pred(B0,y); k&=p0.notna(); a=k&(L.s<=2024);b=k&(L.s>=2025); print('\n',tg,'miss 2023-24 | 2025-26; base',round(rm(p0,y,a),3),round(rm(p0,y,b),3),'close',round(rm(L[c],y,a&L[c].notna()),3),round(rm(L[c],y,b&L[c].notna()),3)); print('   base bets 1.5+/2.5+',bet(p0,y,o,1.5,k),'|',bet(p0,y,o,2.5,k))
    for n_,cc in ex.items(): p=pred(B0+cc,y); print(f'  {n_:22} {rm(p,y,a)-rm(p0,y,a):+.3f} | {rm(p,y,b)-rm(p0,y,b):+.3f}   1.5+ {bet(p,y,o,1.5,k)} | 2.5+ {bet(p,y,o,2.5,k)}')
    if tg=='TOTAL':
        for since in(2018,): p=pred(B0,y,2020,since); print('   trained since 2018',round(rm(p,y,a),3),round(rm(p,y,b),3),bet(p,y,o,1.5,k),'|',bet(p,y,o,2.5,k))


# ---- lineup news: who is out tonight, graded at the opener, at the close, and at a number partway
p0=pred(MA,'mar'); p1=pred(MA+['d_now'],'mar'); t0=pred(TO,'tt',2020,2018); t1=pred(TO+['s_now'],'tt',2020,2018)
k=(L.s>=2024)&(L.gn>=3)&L.mar.notna()&L.osm.notna()&L.csm.notna()&p1.notna()
L['ln']=L.osm+.0; mv=(L.csm-L.osm); news=(L.hmn+L.amn); d=(p1-L.osm)
def g(m,num,p,th,y='mar'):
    e=(p-num)[m]; q=m&((p-num).abs()>=th); w=pd.Series(u((L[y]-num)[q]*np.sign((p-num)[q])),L.index[q]); 
    return f"{(w>0).sum()}-{(w<0).sum()} {w.sum():+.1f}u {100*w.mean():+.1f}% "+' '.join(f'{v:+.0f}' for v in w.groupby(L.s[q]).sum())
print('=== SPREADS with the lineup'); 
for th in(1.5,2,2.5,3,4): print(th,'open',g(k,L.osm,p1,th),'| halfway',g(k,(L.osm+L.csm)/2,p1,th),'| close',g(k,L.csm,p1,th),'| no lineup, open',g(k,L.osm,p0,th))
sel=k&(d.abs()>=2.5); s_=np.sign(d); m=(mv*s_)[sel]; print('of the 2.5+ bets, line moved our way by',m.mean().round(2),'| moved 1+',(m>=1).mean().round(2),'| not at all or against',(m<=0).mean().round(2))
w=pd.Series(u((L.mar-L.osm)*s_),L.index); 
for l,q in(('moved our way 1+',sel&(mv*s_>=1)),('moved our way under 1',sel&(mv*s_>0)&(mv*s_<1)),('did not move or against',sel&(mv*s_<=0)),('a regular out tonight (news)',sel&(news>0)),('nobody new out',sel&(news==0))): print('  ',l,int((w[q]>0).sum()),int((w[q]<0).sum()),round(w[q].sum(),1),round(100*w[q].mean(),1))
kt=(L.s>=2024)&(L.gn>=3)&L.tt.notna()&L.ot.notna()&L.ct.notna()&t1.notna(); print('=== TOTALS with lineup')
for th in(1.5,2.5,4): print(th,'open',g(kt,L.ot,t1,th,'tt'),'| close',g(kt,L.ct,t1,th,'tt'),'| no lineup open',g(kt,L.ot,t0,th,'tt'))
