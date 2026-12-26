import pandas as pd,numpy as np,re,unicodedata
from collections import defaultdict,Counter
nm=lambda s:re.sub(r'\b(jr|sr|ii|iii|iv)\b|[^a-z ]','',unicodedata.normalize('NFKD',str(s)).encode('ascii','ignore').decode().lower()).strip()
XY={'ATL':(33.76,-84.40,-5),'CHI':(41.85,-87.62,-6),'CON':(41.49,-72.09,-5),'DAL':(32.73,-97.11,-6),'GS':(37.77,-122.39,-8),'IND':(39.76,-86.16,-5),'LV':(36.09,-115.18,-8),'LA':(34.04,-118.27,-8),'MIN':(44.98,-93.28,-6),'NY':(40.68,-73.98,-5),'PHX':(33.45,-112.07,-8),'SEA':(47.62,-122.35,-8),'WSH':(38.90,-77.02,-5),'TOR':(43.64,-79.38,-5),'POR':(45.53,-122.67,-8)}
def mi(a,b):
    p,q=np.radians(XY[a][:2]),np.radians(XY[b][:2]); h=np.sin((q[0]-p[0])/2)**2+np.cos(p[0])*np.cos(q[0])*np.sin((q[1]-p[1])/2)**2; return 7917.5*np.arcsin(np.sqrt(h))
E=pd.concat([pd.read_parquet(f'er{y}.parquet').assign(sea=y) for y in range(2018,2027)]); S=pd.concat([pd.read_parquet(f'sr{y}.parquet').assign(sea=y) for y in range(2018,2027)]); print('roster rows',len(E),len(S),E.groupby('sea').size().to_dict())
bio={}
for r in S.itertuples(): 
    h=re.match(r'(\d+)-(\d+)',str(r.height)); k=nm(r.player); b=bio.setdefault(k,{}); b['dob']=pd.to_datetime(r.birth_date,format='mixed',errors='coerce'); b['h']=int(h[1])*12+int(h[2]) if h else b.get('h'); b['col']=str(r.school) if r.school and str(r.school) not in('None','nan',' ') else b.get('col'); b['pos']=r.position
for r in E.itertuples():
    b=bio.setdefault(nm(r.display_name),{}); h=re.match(r"(\d+)' ?(\d+)",str(r.height)); b.setdefault('h',int(h[1])*12+int(h[2]) if h else None); b['ctry']=r.birth_place_country; b['st']=r.birth_place_state; b['city']=r.birth_place_city
    if pd.isna(b.get('dob',pd.NaT)): b['dob']=pd.to_datetime(r.date_of_birth,errors='coerce',utc=True).tz_localize(None) if r.date_of_birth else pd.NaT
D=pd.read_pickle('D.pkl'); D['gid']=D.gid.astype(str); L=pd.read_pickle('L18.pkl'); 
for c in 'hs as_ os ot omh oma cs ct cmh cma'.split(): L[c]=pd.to_numeric(L[c],errors='coerce')
L=L[L.hs.notna()&L.type.isin([2,3])&L.h.isin(XY)&L.a.isin(XY)].sort_values('date').reset_index(drop=True); L['t']=pd.to_datetime(L.date,utc=True); SC=pd.concat([pd.read_parquet(f'sc{y}.parquet') for y in range(2018,2027)]).drop_duplicates('game_id'); SC['gid']=SC.game_id.astype(str); L=L.merge(SC[['gid','attendance','broadcast_market','broadcast_name','neutral_site','venue_address_city','notes_headline','status_period']],on='gid',how='left')
P=pd.concat([pd.read_parquet(f'p{y}.parquet',columns=['game_id','season','season_type','game_date','athlete_id','athlete_display_name','team_abbreviation','minutes','points','athlete_position_abbreviation','starter']) for y in range(2018,2027)]); P['minutes']=pd.to_numeric(P.minutes,errors='coerce').fillna(0); P=P[P.minutes>0]; P['gid']=P.game_id.astype(str); P['k']=P.athlete_display_name.map(nm)
print('bio matched share of minutes',round(P[P.k.isin(bio)].minutes.sum()/P.minutes.sum(),3),'college',round(P[P.k.map(lambda k:bool(bio.get(k,{}).get('col')))].minutes.sum()/P.minutes.sum(),3))
G={g:x for g,x in P.groupby('gid')}; hist=defaultdict(list); team=defaultdict(list); lastteam={}; X=[]; pl=[]; meet={}; seen=defaultdict(set)
for r in L.itertuples():
    row={'gid':r.gid}; bx=G.get(r.gid); prof={}
    for sd,t,o in(('h',r.h,r.a),('a',r.a,r.h)):
        T=team[(r.s,t)]; hq=hist[(r.s,t)][-6:]; row[sd+'n']=len(T); here=r.h
        if T:
            q=T[-1]; d=(r.t-q['t']).total_seconds()/86400; row[sd+'rest']=min(d,10); row[sd+'mi']=mi(q['c'],here); row[sd+'tz']=XY[here][2]-XY[q['c']][2]; row[sd+'g4']=sum((r.t-z['t']).total_seconds()/86400<4.3 for z in T[-4:])+1; row[sd+'g7']=sum((r.t-z['t']).total_seconds()/86400<7.3 for z in T[-5:])+1; row[sd+'mi7']=row[sd+'mi']+sum(z['mi'] for z in T[-5:] if (r.t-z['t']).total_seconds()/86400<7.3); row[sd+'ot']=q['ot']; row[sd+'lm']=q['m']; row[sd+'bord']=float((q['c']=='TOR')!=(here=='TOR'))
            k=0
            for z in reversed(T):
                if z['home']==(sd=='h'): k+=1
                else: break
            row[sd+'run']=k+1; row[sd+'l5']=np.mean([z['m']>0 for z in T[-5:]]); row[sd+'w']=np.mean([z['m']>0 for z in T]); s=0
            for z in reversed(T):
                if (z['m']>0)==(T[-1]['m']>0): s+=1
                else: break
            row[sd+'str']=s*(1 if T[-1]['m']>0 else -1); row[sd+'same']=float(q['o']==o)
        else: row[sd+'mi']=0
        w=Counter()
        for z in hq:
            for k,m in z.items(): w[k]+=m/len(hq)
        if bx is not None and w:   # who is really playing tonight, at their recent minutes
            now=set(bx[bx.team_abbreviation==t].k); out={k:m for k,m in w.items() if k not in now and m>=12}; w={k:m for k,m in w.items() if k in now}; row[sd+'out']=sum(out.values())
        if w:
            tot=sum(w.values()); f=lambda fn:(lambda v:np.nan if not v else np.average([a for a,_ in v],weights=[b for _,b in v]))([(fn(bio[k]),m) for k,m in w.items() if k in bio and fn(bio[k]) is not None and fn(bio[k])==fn(bio[k])])
            row[sd+'age']=f(lambda b:(r.t.tz_localize(None)-b['dob']).days/365.25 if pd.notna(b.get('dob')) else None); row[sd+'ht']=f(lambda b:b.get('h')); row[sd+'intl']=f(lambda b:float(b.get('ctry') not in('USA',None,'United States')) if b.get('ctry') else None); row[sd+'vet']=f(lambda b:float((r.t.tz_localize(None)-b['dob']).days/365.25>=31) if pd.notna(b.get('dob')) else None)
            big=[(bio[k]['h'],m) for k,m in w.items() if bio.get(k,{}).get('h') and m>=15]; row[sd+'tall']=max([h for h,_ in big],default=np.nan)
            cs=defaultdict(list)
            for k,m in w.items():
                c=bio.get(k,{}).get('col')
                if c and m>=12: cs[c].append(k)
            row[sd+'colp']=sum(len(v)*(len(v)-1)/2 for v in cs.values()); prof[t]=(w,cs)
            pr={k:len(seen[(r.s,t,k)]) for k in w}; row[sd+'cont']=np.average([min(pr[k],20) for k in w],weights=list(w.values()))
        else: prof[t]=({},{})
    row['mb']=(r.t.tz_convert('America/New_York').hour); row['meet']=meet.get((r.s,)+tuple(sorted((r.h,r.a))),[0,0,0])[0]; mm=meet.get((r.s,)+tuple(sorted((r.h,r.a)))); row['revh']=float(mm is not None and mm[1]==r.a); row['reva']=float(mm is not None and mm[1]==r.h); row['mm']=mm[2] if mm else 0; X.append(row)
    if bx is not None:
        for z in bx.itertuples():
            t=z.team_abbreviation; o=r.a if t==r.h else r.h
            if t not in(r.h,r.a): continue
            b=bio.get(z.k,{}); w,cs=prof[t]; wo,co=prof[o]; c=b.get('col'); lt=lastteam.get(z.athlete_id); bigs=[bio[k]['h'] for k,m in wo.items() if bio.get(k,{}).get('h') and m>=15]
            dob=b.get('dob'); bd=np.nan
            if pd.notna(dob): bd=abs((pd.Timestamp(2000,r.t.month,min(r.t.day,28))-pd.Timestamp(2000,dob.month,min(dob.day,28))).days)
            pl.append((r.gid,z.athlete_id,b.get('h'),(r.t.tz_localize(None)-dob).days/365.25 if pd.notna(dob) else np.nan,b.get('ctry'),c,len(cs.get(c,[])) if c else 0,len(co.get(c,[])) if c else 0,max(bigs,default=np.nan),bd,float(bool(lt and lt.get('was') and o in lt['was'])),b.get('st')))
            q=lastteam.setdefault(z.athlete_id,{'cur':t,'was':set()}); 
            if q['cur']!=t: q['was'].add(q['cur']); q['was'].discard(t); q['cur']=t
        for t in(r.h,r.a):
            q=bx[bx.team_abbreviation==t]; hist[(r.s,t)].append(dict(zip(q.k,q.minutes)))
            for k in q.k: seen[(r.s,t,k)].add(r.gid)
    m=r.hs-r.as_
    for t,o,g,hm in((r.h,r.a,m,True),(r.a,r.h,-m,False)): T=team[(r.s,t)]; T.append(dict(t=r.t,c=r.h,m=g,ot=float((r.status_period or 4)>4),home=hm,o=o,mi=mi(T[-1]['c'],r.h) if T else 0))
    meet[(r.s,)+tuple(sorted((r.h,r.a)))]=[row['meet']+1,r.h if m>0 else r.a,abs(m)]
F=L.merge(pd.DataFrame(X),on='gid'); F.to_pickle('F18.pkl'); pd.DataFrame(pl,columns='gid aid ht age ctry col colm colo opptall bday formr st'.split()).drop_duplicates(['gid','aid']).to_pickle('FP18.pkl'); print(len(F),len(pl)); print(F[['hage','aage','hht','htall','hcolp','hintl','hmi','ami','hcont']].describe().round(2)); print(F[F.s==2026].groupby('h').hage.mean().round(1).to_dict())
