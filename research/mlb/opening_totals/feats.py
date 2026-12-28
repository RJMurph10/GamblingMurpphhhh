import pandas as pd,numpy as np,glob,json,gzip,re,warnings; warnings.filterwarnings('ignore')
from scipy.stats import norm; import scipy.sparse as sps
B='/home/claude/mb/'
gl=pd.concat([pd.read_csv(f,header=None,low_memory=False) for f in sorted(glob.glob(B+'retrosheet/seasons/*/[Gg][Ll]20*.[Tt][Xx][Tt]'))])
g=pd.DataFrame({'game_id':gl[6]+gl[0].astype(str)+gl[1].astype(str),'date':pd.to_datetime(gl[0].astype(str)),'num':gl[1].astype(str),'away':gl[3],'home':gl[6],'ar':gl[9],'hr':gl[10],'outs':gl[11],'night':gl[12]=='N','park':gl[16],'al':gl[19].astype(str),'hl':gl[20].astype(str),'asp':gl[101],'hsp':gl[103]})
def f5(s,n=5):
    o=i=k=0
    while i<len(s) and k<n:
        if s[i]=='(': j=s.index(')',i);o+=int(s[i+1:j]);i=j+1
        else: o+=0 if s[i] in 'xX' else int(s[i]) if s[i].isdigit() else 0;i+=1
        k+=1
    return o
g['af5']=g.al.map(f5);g['hf5']=g.hl.map(f5);g['a1']=g.al.map(lambda s:f5(s,1));g['h1']=g.hl.map(lambda s:f5(s,1)); g['season']=g.date.dt.year
g=g.drop(columns=['al','hl']).sort_values(['date','game_id']).reset_index(drop=True)
inf=pd.read_parquet(B+'info.parquet'); g=g.merge(inf[['game_id','temp','winddir','windspeed','sky','umphome','starttime']],on='game_id',how='left')
# ---- lines
imp=lambda o:np.where(o<0,-o/(-o+100),100/(o+100))
fixn={'NYY':'NYA','NYM':'NYN','CHW':'CHA','CWS':'CHA','CHC':'CHN','LAD':'LAN','SF':'SFN','SFG':'SFN','SD':'SDN','SDP':'SDN','STL':'SLN','KC':'KCA','KCR':'KCA','TB':'TBA','TBR':'TBA','LAA':'ANA','WSH':'WAS','WSN':'WAS','OAK':'ATH','AZ':'ARI'}; fx=lambda t:fixn.get(t,t)
gg=g[['game_id','date','home','away','hr','ar']].copy(); gg['home']=gg.home.map(fx);gg['away']=gg.away.map(fx)
def match(n):  # n: d,home,away,hs,as
    c=gg.merge(n,left_on=['home','away','hr','ar'],right_on=['home','away','hs','as_'],suffixes=('','_o')); c['dd']=(c.d-c.date).abs(); c=c[c.dd<=pd.Timedelta(days=1)].sort_values('dd'); return c.drop_duplicates('game_id').drop_duplicates('k')
m=pd.read_csv(B+'fda-project-1/data/mlb.csv',low_memory=False); s=m[m.home_away=='H'][['game_id','moneyline','total_line']].merge(m[m.home_away=='A'][['game_id','moneyline']],on='game_id',suffixes=('_h','_a')).rename(columns={'moneyline_h':'c_mlh','moneyline_a':'c_mla','total_line':'c_tot'}); s=s[s.game_id.str[3:7].astype(int)<=2020]
o=pd.read_csv(B+'mlb-reference-data/odds_flat.csv',low_memory=False); o['home']=o.home.map(fx);o['away']=o.away.map(fx); K=['date','home','away','home_score','away_score']; BK={'draftkings':'dk','fanduel':'fd','caesars':'cz','betmgm':'mg','bet365':'b3','bet_rivers_ny':'br'}
P=[]
t=o[(o.market=='totals')]; q=o[o.market=='moneyline']; r=o[o.market=='pointspread']
for bk,a in BK.items():
    x=t[t.sportsbook==bk].drop_duplicates(K).set_index(K)
    for w,v in(('o','opening'),('c','closing')):
        T,ov,un=x[f'{v}_total'],x[f'{v}_over_odds'],x[f'{v}_under_odds']; ok=T.between(5,16)&ov.abs().between(100,400)&un.abs().between(100,400); mg=imp(ov)+imp(un); ok&=pd.Series(mg,x.index).between(1.0,1.12)
        P+=[T.where(ok).rename(f'{a}_{w}_tot'),ov.where(ok).rename(f'{a}_{w}_ov'),un.where(ok).rename(f'{a}_{w}_un')]
    x=q[q.sportsbook==bk].drop_duplicates(K).set_index(K)
    for w,v in(('o','opening'),('c','closing')):
        h,a_=x[f'{v}_home_odds'],x[f'{v}_away_odds']; ok=h.abs().between(100,900)&a_.abs().between(100,900)&pd.Series(imp(h)+imp(a_),x.index).between(1.0,1.10)&~((h==-110)&(a_==-110)); P+=[h.where(ok).rename(f'{a}_{w}_mlh'),a_.where(ok).rename(f'{a}_{w}_mla')]
F=pd.concat(P,axis=1).reset_index().rename(columns={'home_score':'hs','away_score':'as_'}); F['d']=pd.to_datetime(F.date); F=F.drop(columns='date'); F['k']=range(len(F)); L1=match(F)
E=[]
def fl(v):
    try: return float(str(v).lower().replace('even','100').replace('o','').replace('u','').replace('+',''))
    except: return np.nan
for l in gzip.open('/tmp/lh/main_mlb_2026.jsonl.gz','rt'):
    z=json.loads(l)
    if z['type']!=2 or z['status']!='STATUS_FINAL': continue
    T={u['homeAway']:u for u in z['teams']}; b=next((b for b in z['books'] if b['id']=='100'),None)
    if not b: continue
    h,a=b['homeTeamOdds'],b['awayTeamOdds']; pr=lambda n:fl((n or {}).get('alternateDisplayValue') or (n or {}).get('american')); op,cl=b.get('open') or {},b.get('close') or {}
    E.append(dict(d=(pd.Timestamp(z['date'])-pd.Timedelta(hours=5)).tz_localize(None).normalize(),home=fx(T['home']['abbr']),away=fx(T['away']['abbr']),hs=T['home']['score'],as_=T['away']['score'],espn=z['id'],start=z['date'],dk_o_tot=pr(op.get('total')),dk_o_ov=pr(op.get('over')),dk_o_un=pr(op.get('under')),dk_c_tot=b.get('overUnder'),dk_c_ov=fl(b.get('overOdds')),dk_c_un=fl(b.get('underOdds')),dk_o_mlh=pr((h.get('open') or {}).get('moneyLine')),dk_o_mla=pr((a.get('open') or {}).get('moneyLine')),dk_c_mlh=fl(h.get('moneyLine')),dk_c_mla=fl(a.get('moneyLine')),rlh=fl(((h.get('close') or {}).get('pointSpread') or {}).get('alternateDisplayValue')),rlhp=fl(((h.get('close') or {}).get('spread') or {}).get('alternateDisplayValue')),rlap=fl(((a.get('close') or {}).get('spread') or {}).get('alternateDisplayValue'))))
E=pd.DataFrame(E); E['k']=range(len(E)); L2=match(E); print('matched',len(L1),len(L2),L1.game_id.str[3:7].value_counts().sort_index().to_dict())
cols=[c for c in list(F.columns)+list(E.columns) if c not in('d','home','away','hs','as_','k')]; L=pd.concat([L1,L2])[['game_id']+sorted(set(cols))]; g=g.merge(L,on='game_id',how='left').merge(s,on='game_id',how='left')
bks=['dk','fd','cz','mg','b3','br']
for w in 'oc':
    fair=[]
    for b in bks:
        if f'{b}_{w}_tot' in g: p=imp(g[f'{b}_{w}_ov']);p=p/(p+imp(g[f'{b}_{w}_un'])); fair.append((g[f'{b}_{w}_tot']+norm.ppf(np.clip(p,.2,.8))*4.4).rename(b))
    g[f'{w}_ft']=pd.concat(fair,axis=1).median(axis=1)
    pm=[pd.Series(imp(g[f'{b}_{w}_mlh'])/(imp(g[f'{b}_{w}_mlh'])+imp(g[f'{b}_{w}_mla'])),g.index).rename(b) for b in bks if f'{b}_{w}_mlh' in g]; g[f'{w}_ph']=pd.concat(pm,axis=1).median(axis=1)
sb=g.c_ft.isna()&g.c_tot.between(5,16); g.loc[sb,'c_ft']=g.c_tot[sb]; ok=g.c_mlh.abs().ge(100)&g.c_mla.abs().ge(100); p=imp(g.c_mlh)/(imp(g.c_mlh)+imp(g.c_mla)); g['c_ph']=g.c_ph.fillna(pd.Series(p,g.index).where(ok))
print(g.groupby('season')[['c_ft','c_ph','o_ft','o_ph']].count().T.to_string())
# ---- weather
dome=g.sky.eq('dome')|(g.windspeed<0); ws=g.windspeed.clip(lower=0).fillna(0).where(~dome,0); g['dome']=dome.astype(int); g['tc']=(np.where(dome|~(g.temp>0),72,g.temp)-72)/10
g['wo']=np.where(g.winddir.isin(['tocf']),1,np.where(g.winddir.isin(['tolf','torf']),.8,0))*ws/10; g['wi']=np.where(g.winddir.isin(['fromcf']),1,np.where(g.winddir.isin(['fromlf','fromrf']),.8,0))*ws/10; g['wx']=np.where(g.winddir.isin(['ltor','rtol']),ws,0)/10; W=(g.park=='CHI11'); g['wwo']=g.wo*W;g['wwi']=g.wi*W
# ---- per-game pitcher/bullpen/offense aggregates
pa=pd.read_parquet(B+'pa.parquet'); w={'BB':.69,'IBB':.69,'HBP':.72,'1B':.89,'2B':1.27,'3B':1.62,'HR':2.10,'ROE':.89}; pa['w']=pa.outcome.map(w).fillna(0.); pa['k']=(pa.outcome=='K')*1.; pa['bb']=pa.outcome.isin(['BB','HBP'])*1.; pa['h']=(pa.outcome=='HR')*1.; pa['gb']=(pa.bt=='G')*1.
gi=g.set_index('game_id'); pa['bat']=np.where(pa.top==1,pa.game_id.map(gi.away),pa.game_id.map(gi.home)); pa['fld']=np.where(pa.top==1,pa.game_id.map(gi.home),pa.game_id.map(gi.away)); C=['n','w','k','bb','h','gb','sw','pn']; pa['n']=1.
A=lambda q,k:{(a,b):r for (a,b),r in zip(q.groupby([ 'game_id',k])[C].sum().index,q.groupby(['game_id',k])[C].sum().values)}
SPd=A(pa[pa.starter==1],'pitcher');OFd=A(pa,'bat');PNd=A(pa[pa.starter==0],'fld'); lg=pa.groupby('season')[C].sum(); lg=(lg.div(lg.n,axis=0)); LG={s:lg.loc[s].values for s in lg.index}
rel=pa[pa.starter==0].groupby(['game_id','fld']).agg(bf=('n','sum'),np_=('pn','sum')); PB={k:v for k,v in zip(rel.index,rel.values)}
class Roll:
    def __init__(s,d,k,p): s.S={};s.d,s.k,s.p=d,k,p
    def get(s,key,y):
        L=LG.get(y-1,LG[2010]); x=s.S.get(key)
        if x is None: return np.r_[L[1:],0.,22.]
        if x[1]!=y: x[0]=x[0]*s.k;x[1]=y
        v=x[0]; return np.r_[(v[1:]+s.p*L[1:])/(v[0]+s.p),v[0],x[3]/x[2] if x[2] else 22.]
    def add(s,key,y,r):
        x=s.S.setdefault(key,[np.zeros(len(C)),y,0.,0.]); x[0]=x[0]*s.d+r;x[2]=x[2]*.93+1;x[3]=x[3]*.93+r[0]
SP,OF,PN,OF2=Roll(.97,.75,250),Roll(.985,.5,600),Roll(.98,.5,400),Roll(.93,.3,500); use={};last={};ump={};pk={};R=[]
nm=['w','k','bb','h','gb','sw','pn','n','dep']
for r in g.itertuples():
    y=r.season; f={'game_id':r.game_id}
    for sd,tm,pid in(('a',r.away,r.asp),('h',r.home,r.hsp)):
        for a,v in zip(nm,SP.get(pid,y)): f[f'{sd}s_{a}']=v
        v=OF.get(tm,y); f[f'{sd}o_w'],f[f'{sd}o_k'],f[f'{sd}o_h']=v[0],v[1],v[3]; f[f'{sd}o2_w']=OF2.get(tm,y)[0]; v=PN.get(tm,y); f[f'{sd}p_w'],f[f'{sd}p_k'],f[f'{sd}p_sw']=v[0],v[1],v[5]
        u=[(d,b,n) for d,b,n in use.get(tm,[]) if 0<(r.date-d).days<=3]; f[f'{sd}_pen3']=sum(b for _,b,_ in u); f[f'{sd}_pen1']=sum(b for d,b,_ in u if (r.date-d).days==1); l=last.get(tm); f[f'{sd}_dan']=int(bool(l and (r.date-l[0]).days==1 and l[1] and not r.night)); f[f'{sd}_rest']=min((r.date-l[0]).days,5) if l else 5; l=last.get(pid); f[f'{sd}_srest']=min((r.date-l[0]).days,30) if l else 30
    h=ump.get(r.umphome,[]); f['ump']=sum(h)/(len(h)+60); z=pk.get(r.park,{}); a=sum(z.get(k,(0,0))[0] for k in range(y-3,y+1)); b=sum(z.get(k,(0,0))[1] for k in range(y-3,y+1)); f['pf']=np.log((a+150*8.8)/(b+150)/8.8); R.append(f)
    for tm,pid,sp_ in((r.away,r.asp,1),(r.home,r.hsp,1)):
        x=SPd.get((r.game_id,pid)); 
        if x is not None: SP.add(pid,y,x)
        x=OFd.get((r.game_id,tm)); 
        if x is not None: OF.add(tm,y,x);OF2.add(tm,y,x)
        x=PNd.get((r.game_id,tm)); 
        if x is not None: PN.add(tm,y,x)
        x=PB.get((r.game_id,tm)); use[tm]=[*use.get(tm,[])[-6:],(r.date,x[0] if x is not None else 0,x[1] if x is not None else 0)]; last[tm]=(r.date,r.night); last[pid]=(r.date,r.night)
    if r.c_ft==r.c_ft: ump.setdefault(r.umphome,[]).append(r.ar+r.hr-r.c_ft)
    c=pk.setdefault(r.park,{}).get(y,(0,0)); pk[r.park][y]=(c[0]+(r.ar+r.hr)*min(1,51/max(r.outs,45)),c[1]+1)
g=g.merge(pd.DataFrame(R),on='game_id')
# ---- ratings learned from earlier closing lines, and from earlier runs: teams, starters, parks, weather solved together
mg=norm.ppf(g.c_ph.clip(.15,.85))*4.3; g['c_rh']=(g.c_ft+mg)/2;g['c_ra']=(g.c_ft-mg)/2
wx=['tc','wo','wi','wx','wwo','wwi']; tms={t:i for i,t in enumerate(sorted(set(g.home)|set(g.away)))}; nt=len(tms); day=(g.date-g.date.min()).dt.days.values; out=np.full((len(g),6),np.nan)
H,A_=g.home.map(tms).values,g.away.map(tms).values; hs_,as_=g.hsp.values,g.asp.values; pks=g.park.values; X6=g[wx].values
run9=np.clip(51/np.maximum(g.outs.values,51),0,1)
def solve(ix,q,t0,ya,yh,hl,lt,ls,lp):
    sp={p:i for i,p in enumerate(sorted(set(np.r_[hs_[ix],as_[ix]])))}; pp={p:i for i,p in enumerate(sorted(set(pks[ix])))}; n=len(ix); ns,npk=len(sp),len(pp); N=2+6+2*nt+ns+npk; o1=8;o2=8+nt;o3=8+2*nt;o4=o3+ns
    i=np.arange(n); hsi=np.array([sp[x] for x in hs_[ix]]);asi=np.array([sp[x] for x in as_[ix]]);pi=np.array([pp[x] for x in pks[ix]])
    rows=[];cols=[];vals=[]
    for off,ho,bt,fl_,s_ in((0,0,A_[ix],H[ix],hsi),(n,1,H[ix],A_[ix],asi)):
        for c in(np.zeros(n,int),o1+bt,o2+fl_,o3+s_,o4+pi): rows.append(off+i);cols.append(c);vals.append(np.ones(n))
        if ho: rows.append(off+i);cols.append(np.ones(n,int));vals.append(np.ones(n))
        for k in range(6): rows.append(off+i);cols.append(np.full(n,2+k));vals.append(X6[ix,k])
    X=sps.csr_matrix((np.concatenate(vals),(np.concatenate(rows),np.concatenate(cols))),shape=(2*n,N)); wt=.5**((t0-day[ix])/hl); wt=np.r_[wt,wt]; Xw=X.multiply(wt[:,None]).tocsr(); M=(X.T@Xw).toarray(); lam=np.r_[1e-3,1e-3,np.full(6,lp*.5),np.full(2*nt,lt),np.full(ns,ls),np.full(npk,lp)]; M[np.arange(N),np.arange(N)]+=lam; b=np.linalg.solve(M,Xw.T@np.r_[ya[ix],yh[ix]])
    res=[]
    for j in q:
        S=lambda p:b[o3+sp[p]] if p in sp else np.nan; p_=b[o4+pp[pks[j]]] if pks[j] in pp else 0.; wv=X6[j]@b[2:8]; res.append((b[0]+b[o1+A_[j]]+b[o2+H[j]]+np.nan_to_num(S(hs_[j]))+p_,b[0]+b[1]+b[o1+H[j]]+b[o2+A_[j]]+np.nan_to_num(S(as_[j]))+p_,wv))
    return res
ya,yh=g.c_ra.values,g.c_rh.values; ra,rh=np.clip(g.ar.values*run9,0,12).astype(float),np.clip(g.hr.values*run9,0,12).astype(float); okm=~np.isnan(ya)
for t0 in np.unique(day):
    q=np.where(day==t0)[0]; base=(day<t0)&(day>t0-420); ix=np.where(base&okm)[0]
    if len(ix)>300: out[q,:3]=solve(ix,q,t0,ya,yh,60,.3,.6,1.)
    ix=np.where(base)[0]
    if len(ix)>300: out[q,3:]=solve(ix,q,t0,ra,rh,130,60,60,120)
g[['mk_a','mk_h','mk_w','rr_a','rr_h','rr_w']]=out; g['sd_n']=0
g.to_pickle(B+'G.pkl'); print(g.shape)
z=g[g.o_ft.notna()&g.mk_a.notna()]; T=z.ar+z.hr; mk=z.mk_a+z.mk_h+2*z.mk_w; print('corr of market rating with open',np.corrcoef(mk,z.o_ft)[0,1],'close',np.corrcoef(mk[z.c_ft.notna()],z.c_ft[z.c_ft.notna()])[0,1]); y=z[z.c_ft.notna()]; print('move corr',np.corrcoef((mk-z.o_ft)[y.index],y.c_ft-y.o_ft)[0,1])
