import pandas as pd,numpy as np,re,unicodedata,json,glob,sys,pickle
from sklearn.ensemble import HistGradientBoostingRegressor as H
LG=sys.argv[1]; GF=sys.argv[2] if len(sys.argv)>2 else None
nk=lambda n: re.sub(r"[^a-z]","",re.sub(r"\s+(jr|sr|ii|iii|iv|v)\.?$","",unicodedata.normalize('NFKD',str(n).lower())))
ST=['y','a','c','td','car','ry','rec','wy']
num=lambda s:pd.to_numeric(s,errors='coerce').fillna(0.)
if LG=='cfb':
    P=[];S=[]
    for y in range(2018,2027):
        d=pd.read_parquet(f'/home/claude/rk/raw/cfb_{y}.pq'); s=pd.read_parquet(f'/home/claude/rk/raw/cfbs_{y}.pq'); k=['game_id','athlete_id','team_id','athlete_name']
        S.append(s.assign(t=pd.to_datetime(s.game_date,utc=True,format='mixed'),yr=y).drop_duplicates('game_id')[['game_id','t','yr','neutral_site','home_id','away_id','home_score','away_score']])
        q=d[d.category=='passing'].drop_duplicates(k); ca=q['completions/passingAttempts'].astype(str).str.split('/'); q=q[k].assign(c=num(ca.str[0]),a=num(ca.str[1]),y=num(q.passingYards),td=num(q.passingTouchdowns))
        r=d[d.category=='rushing'].drop_duplicates(k); r=r[k].assign(car=num(r.rushingAttempts),ry=num(r.rushingYards)); w=d[d.category=='receiving'].drop_duplicates(k); w=w[k].assign(rec=num(w.receptions),wy=num(w.receivingYards))
        P.append(q.merge(r,on=k,how='outer').merge(w,on=k,how='outer').assign(yr=y))
    P=pd.concat(P);S=pd.concat(S)
    for c in('home_id','away_id','game_id'): S[c]=S[c].astype(int)
    P['game_id']=P.game_id.astype(int);P['team_id']=P.team_id.astype(int); S=S.dropna(subset=['home_score','away_score'])
    S['hm']=np.where(S.neutral_site==True,0,1); S['xh']=np.nan;S['xa']=np.nan; LGS=dict(a=31.,y=7.3,c=37.,r=4.6,pt=27.); HF=1.3
else:
    P=pd.concat([pd.read_csv(f'/home/claude/rk/raw/nflw_{y}.csv',low_memory=False) for y in range(2018,2027)])
    P=P.rename(columns={'player_id':'athlete_id','player_display_name':'athlete_name','team':'team_id','season':'yr','passing_yards':'y','attempts':'a','completions':'c','passing_tds':'td','carries':'car','rushing_yards':'ry','receptions':'rec','receiving_yards':'wy'})
    P['tg']=P.targets.fillna(0); P=P[(P[ST].fillna(0).abs().sum(axis=1)>0)|(P.tg>0)][['game_id','athlete_id','athlete_name','team_id','yr','tg']+ST]
    g=pd.read_csv(GF,low_memory=False); g=g[(g.season>=2018)]; S=g.assign(t=pd.to_datetime(g.gameday+' '+g.gametime.fillna('13:00')).dt.tz_localize('America/New_York').dt.tz_convert('UTC'),yr=g.season,home_id=g.home_team,away_id=g.away_team,hm=np.where(g.location=='Neutral',0,1),xh=g.total_line/2+g.spread_line/2,xa=g.total_line/2-g.spread_line/2)
    S=S.dropna(subset=['home_score']); S=S[['game_id','t','yr','home_id','away_id','home_score','away_score','hm','xh','xa']]; LGS=dict(a=34.,y=7.0,c=27.,r=4.4,pt=22.5); HF=1.
P[ST]=P[ST].fillna(0.); P=P[P.game_id.isin(S.game_id)]
T=P.groupby(['game_id','team_id'])[ST].sum().reset_index()
A=S.assign(team_id=S.home_id,opp=S.away_id,pf=S.home_score,pa=S.away_score,ip=S.xh,io=S.xa); B=S.assign(team_id=S.away_id,opp=S.home_id,pf=S.away_score,pa=S.home_score,ip=S.xa,io=S.xh,hm=-S.hm)
G=pd.concat([A,B])[['game_id','t','yr','team_id','opp','pf','pa','ip','io','hm']].merge(T,on=['game_id','team_id'],how='left')
G=G.merge(T.rename(columns={c:'o_'+c for c in ST}).rename(columns={'team_id':'opp'}),on=['game_id','opp'],how='left').sort_values(['t','game_id'])
new=lambda:dict(off=0.,de=0.,a=LGS['a'],y=LGS['y'],c=LGS['c'],r=LGS['r'],da=LGS['a'],dy=LGS['y'],dc=LGS['c'],dr=LGS['r'],yr=0)
st={};rows=[]
for gid,q in G.groupby('game_id',sort=False):
    pre={}
    for r in q.itertuples():
        s=st.setdefault(r.team_id,new())
        if s['yr']!=r.yr:
            for k,v in new().items():
                if k!='yr': s[k]=v+.55*(s[k]-v)
            s['yr']=r.yr
        pre[r.team_id]=dict(s)
    for r in q.itertuples():
        u=pre[r.team_id];o=pre.get(r.opp) or new(); e=LGS['pt']+u['off']+o['de']+HF*r.hm; eo=LGS['pt']+o['off']+u['de']-HF*r.hm
        rows.append((gid,r.team_id,r.t,r.hm,r.ip if r.ip==r.ip else e,r.io if r.io==r.io else eo,u['a'],u['y'],u['c'],u['r'],o['da'],o['dy'],o['dc'],o['dr'],o['a']+o['c']))
        s=st[r.team_id]; s['off']+=.12*(r.pf-e); s['de']+=.12*(r.pa-eo)
        if r.a==r.a and r.a>0: s['a']+=.15*(r.a-s['a']); s['y']+=.12*(r.y/r.a-s['y'])
        if r.car==r.car and r.car>0: s['c']+=.15*(r.car-s['c']); s['r']+=.12*(r.ry/r.car-s['r'])
        if r.o_a==r.o_a and r.o_a>0: s['da']+=.12*(r.o_a-s['da']); s['dy']+=.1*(r.o_y/r.o_a-s['dy'])
        if r.o_car==r.o_car and r.o_car>0: s['dc']+=.12*(r.o_car-s['dc']); s['dr']+=.1*(r.o_ry/r.o_car-s['dr'])
F=pd.DataFrame(rows,columns='game_id team_id t hm exp eo ta ty tc tr oda ody odc odr opl'.split()); F['marg']=F.exp-F.eo; F['ptot']=F.exp+F.eo
P=P.merge(F,on=['game_id','team_id']).merge(T.rename(columns={c:'T_'+c for c in ST}),on=['game_id','team_id']).sort_values('t')
MK={'Pass yds':('y','a',12),'Pass att':('a','a',12),'Completions':('c','a',12),'Pass TDs':('td','a',12),'Rush yds':('ry','car',3),'Carries':('car','car',3),'Rec yds':('wy','rec',1),'Receptions':('rec','rec',1)}
props=[]
for y in(2024,2025,2026):
    for x in glob.glob(f'/tmp/cg/{LG}/{y}/*.json'):
        J=json.load(open(x)); J=J if isinstance(J,list) else J.get('games',[J])
        for g in J:
            for r in g.get('props',[]):
                if r[2] in MK and r[6] is not None and r[3] is not None: props.append((y,g['date'],nk(r[0]),r[0],r[2],r[3],r[4],r[5],r[6]))
D=pd.DataFrame(props,columns='yr d k n m line o u act'.split()).drop_duplicates(['d','k','m']); D['tl']=pd.to_datetime(D.d,utc=True,format='mixed'); P['k']=P.athlete_name.map(nk)

if 'tg' not in P: P['tg']=P.rec
Dz=D[D.m.isin(['Rush yds','Carries','Rec yds','Receptions'])].copy(); Dz['cat']=np.where(Dz.m.isin(['Rush yds','Carries']),'car','rec'); Dz=Dz.drop_duplicates(['k','d','cat'])
GT={t:g for t,g in F.groupby('team_id')}; PK={k:g for k,g in P[['k','t','yr','team_id','athlete_id','athlete_name','game_id']].groupby('k')}
flag={'car':set(),'rec':set()}; have=set(zip(P.k,P.game_id)); add=[]
for r in Dz.itertuples():
    g=PK.get(r.k)
    if g is None: continue
    q=g[(g.t<r.tl+pd.Timedelta('16h'))&(g.yr==r.yr)]
    if not len(q): continue
    l=q.iloc[-1]; e=GT[l.team_id]; e=e[(e.t-r.tl).abs()<pd.Timedelta('16h')]
    if not len(e): continue
    e=e.iloc[0]; flag[r.cat].add((l.athlete_id,e.game_id))
    if (r.k,e.game_id) not in have:
        have.add((r.k,e.game_id)); add.append(dict(k=r.k,yr=r.yr,athlete_id=l.athlete_id,athlete_name=l.athlete_name,**e.to_dict()))
A=pd.DataFrame(add); print('zero games added',len(A))
A=A.merge(T.rename(columns={c:'T_'+c for c in ST}),on=['game_id','team_id'],how='left'); A[ST+['tg']]=0.; P=pd.concat([P,A],ignore_index=True).sort_values('t')
key=list(zip(P.athlete_id,P.game_id)); P['F_car']=[x in flag['car'] for x in key]; P['F_rec']=[x in flag['rec'] for x in key]
out=[]
CTX='hm exp eo marg ptot ta ty tc tr oda ody odc odr opl'.split()
for m,(c,v,mn) in MK.items():
    vt=P[P[v]>0] if v=='a' else P[(P.car>0)|P.F_car] if v=='car' else P[(P.tg>0)|P.F_rec]; f=[]
    for aid,g in vt.groupby('athlete_id'):
        h=[]
        for r in g[['game_id','team_id','yr',c,v,'T_'+v]].itertuples(index=False):
            gi,ti,yr,x,vv,tv=r; se=[z for z in h if z[0]==yr]
            if len(se)>=2:
                X_=np.array([z[1] for z in se]);V=np.array([z[2] for z in se]);Sh=np.array([z[3] for z in se]);w=.5**(np.arange(len(se))[::-1]/4.); ol=[z for z in h if z[0]<yr]
                big=X_[Sh>=.6*Sh.max()]
                f.append((gi,aid,ti,X_.mean(),(w*X_).sum()/w.sum(),(w*V).sum()/w.sum(),X_[-3:].mean(),(w*X_).sum()/max(1,(w*V).sum()),np.median(X_),X_.std(),len(se),Sh[-1],Sh[-3:].mean(),Sh.mean(),big.mean(),np.mean([z[1] for z in ol[-12:]]) if ol else np.nan,len(ol)))
            h.append((yr,x,vv,vv/max(1,tv)))
    FC='avg rq vq l3 eff med sd ng sl s3 sm big old nold'.split(); f=pd.DataFrame(f,columns=['game_id','athlete_id','team_id']+FC); q=P.merge(f,on=['game_id','athlete_id','team_id']); q['Y']=q[c]; q['share']=q[v]/q['T_'+v].clip(lower=1)
    d=D[D.m==m].merge(q.drop(columns=['yr','o','u','d'],errors='ignore'),on='k'); d=d[(d.t-d.tl).abs()<pd.Timedelta('16h')].drop_duplicates(['d','k']); 
    if len(d)<100: print(m,'few',len(d)); continue
    for y in(2024,2025,2026):
        te=d[d.yr==y]
        if len(te)<20: continue
        lo=te.avg.quantile(.03); tr=q[(q.yr<y)&(q.avg>=lo)]
        if v=='a': tr=tr[tr.a>=8]
        XS=FC+CTX; kw=dict(loss='poisson' if c in('td','rec','car','a','c') else 'squared_error',max_iter=200,learning_rate=.04,max_leaf_nodes=12,min_samples_leaf=60,l2_regularization=5,max_features=.6)
        Yt=tr.Y.clip(lower=0)
        def fit(trX,trY,teX,n=3): return sum(H(**kw,random_state=s).fit(trX,trY).predict(teX) for s in range(n))/n
        oof=np.zeros(len(tr)); yrs=tr.yr.values
        for fo in range(3):
            i=(yrs%3)==fo
            if i.any() and (~i).any(): oof[i]=fit(tr[XS][~i],Yt[~i],tr[XS][i],1)
        mu=fit(tr[XS],Yt,te[XS]); od=np.argsort(oof); os_=oof[od]; oy=tr.Y.values[od]; pu=[]
        for a,l in zip(mu,te.line):
            j=np.searchsorted(os_,a); K=min(500,len(os_)//6); s=slice(max(0,j-K),j+K); z=oy[s] if c in('td','rec') else oy[s]*a/np.maximum(os_[s],.1); n1=(z<l).sum();n2=(z>l).sum(); pu.append(n1/max(1,n1+n2))
        if LG=='cfb' and v in('rec','car'):
            z=d[d.yr!=y]; b=pd.qcut(pd.concat([z.avg,te.avg]),5,labels=False,duplicates='drop').values; zr=[(z.act.values[b[:len(z)]==i]==0).mean() for i in range(5)]; pz=np.array([zr[int(i)] for i in b[len(z):]]); mu=mu*(1-pz); pu=list(pz+(1-pz)*np.array(pu))
        out.append(te[['yr','d','n','m','line','o','u','act','avg','l3','share','marg','ng','sl','sm']].assign(mu=mu,pu=pu,bowl=((te.t.dt.month==12)&(te.t.dt.day>=14)|(te.t.dt.month==1)).astype(int)))
    print(m,len(d),flush=True)
R=pd.concat(out); R.to_pickle(f'/tmp/all_{LG}.pkl')
