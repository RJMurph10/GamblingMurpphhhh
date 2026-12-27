exec(open('/tmp/ml/t.py').read().split("if __name__=='__main__':")[0])
import collections
def am(x):
    try: return float(str((x or {}).get('american') or (x or {}).get('alternateDisplayValue')).replace('+','').replace('EVEN','100'))
    except Exception: return np.nan
def lh(path,types=(2,3)):
    rows=[]
    for l in gzip.open(path):
        j=json.loads(l)
        if (types and j.get('type') not in types) or j.get('status')!='STATUS_FINAL' or len(j['teams'])<2: continue
        h=next((t for t in j['teams'] if t['homeAway']=='home'),None);a=next((t for t in j['teams'] if t['homeAway']=='away'),None)
        if not h or not a or h.get('score') is None or a.get('score') is None: continue
        r=dict(s=j['season'],dt=pd.Timestamp(j['date']).tz_convert('America/New_York').tz_localize(None),h=h['abbr'],a=a['abbr'],hs=h['score'],as_=a['score'],post=j['type']==3)
        q={'open':[],'close':[]};sp=[]
        for b in j.get('books',[]):
            H,A=b.get('homeTeamOdds',{}),b.get('awayTeamOdds',{})
            if isinstance(b.get('spread'),(int,float)): sp.append(b['spread'])
            for w in q:
                u,v=am(H.get(w,{}).get('moneyLine')),am(A.get(w,{}).get('moneyLine'))
                if w=='close' and not(u==u and v==v):
                    try:u,v=float(H.get('moneyLine')),float(A.get('moneyLine'))
                    except Exception: pass
                if u==u and v==v and abs(u)>=100 and abs(v)>=100:
                    I=float(im(np.array(u))+im(np.array(v)))
                    if 1.0<I<1.12: q[w].append((float(im(np.array(u)))/I,u,v))
        for w,k in(('open','o'),('close','c')):
            if q[w]: med=np.median([x[0] for x in q[w]]); x=min(q[w],key=lambda x:abs(x[0]-med)); r['mlh_'+k],r['mla_'+k]=x[1:]
        r['sp']=np.median(sp) if sp else np.nan; rows.append(r)
    return pd.DataFrame(rows)
def sbr(f):
    n=pd.DataFrame(json.load(open(f))); n=n[pd.to_numeric(n.date,errors='coerce').notna()].copy(); n['dt']=pd.to_datetime(n.date.astype(float).astype(int).astype(str),errors='coerce'); return n[n.dt.notna()]
S={}
# NFL, CFB
g=pd.read_csv('/tmp/jcm/g.csv',low_memory=False); g=g[(g.season>=2006)&g.result.notna()]
S['NFL']=pd.DataFrame(dict(s=g.season,dt=pd.to_datetime(g.gameday),h=g.home_team,a=g.away_team,hs=g.home_score,as_=g.away_score,post=g.game_type!='REG',mlh_c=g.home_moneyline,mla_c=g.away_moneyline,sp=-g.spread_line,neu=g.location=='Neutral',conf=g.div_game==1))
d=pd.read_csv('/home/claude/roi/fb/football.csv',low_memory=False); d=d[(d.league=='cfb')&d.home_pts.notna()&d.season.ge(2013)]
c=pd.DataFrame(dict(s=d.season,dt=pd.to_datetime(d.kickoff,utc=True,errors='coerce').dt.tz_localize(None),h=d.home,a=d.away,hs=d.home_pts,as_=d.away_pts,post=False,mlh_c=d.ml_home,mla_c=d.ml_away,sp=d.spread_close,neu=d.neutral.astype(bool)))
x=lh('/tmp/lh/main_college-football_2026.jsonl.gz'); S['CFB']=pd.concat([c,x])
# NBA
n=pd.read_csv('/home/claude/nbaprops/research/nba/data/games.csv',low_memory=False); n=n[n.ml_home.notna()&n.season.le(2022)]
print('nba season 2010 ends',n[n.season==2010].date.max()); S['NBA']=pd.concat([pd.DataFrame(dict(s=n.season+1,dt=pd.to_datetime(n.date),h=n.home,a=n.away,hs=n.home_pts,as_=n.away_pts,mlh_c=n.ml_home,mla_c=n.ml_away,sp=n.spread_close,neu=n.neutral.astype(bool),post=False))]+[lh(f'/tmp/lh/main_nba_{y}.jsonl.gz') for y in(2024,2025,2026,2027)])
# NHL
A=pd.read_pickle('/tmp/ml/NHL.pkl'); S['NHL']=pd.DataFrame(dict(s=A.s,dt=A.dt,h=A.h,a=A.a,hs=A.margin,as_=0,post=False,mlh_c=A.home_close_ml,mla_c=A.away_close_ml,mlh_o=A.home_open_ml,mla_o=A.away_open_ml))
# MLB
n=sbr('/tmp/ml/mlb.json'); 
S['MLBold']=pd.DataFrame(dict(s=n.season,dt=n.dt,h=n.home_team,a=n.away_team,hs=N(n.home_final),as_=N(n.away_final),post=False,mlh_c=N(n.home_close_ml),mla_c=N(n.away_close_ml))); S['MLB']=pd.DataFrame()
if True: _x=pd.concat([pd.DataFrame(dict(s=n.season,dt=n.dt,h=n.home_team,a=n.away_team,hs=N(n.home_final),as_=N(n.away_final),post=False,mlh_c=N(n.home_close_ml),mla_c=N(n.away_close_ml),mlh_o=N(n.home_open_ml),mla_o=N(n.away_open_ml)))]+[lh(f'/tmp/lh/main_mlb_{y}.jsonl.gz') for y in(2022,2023,2024,2025,2026)])
# college hoops
X=pd.read_pickle('/home/claude/cb2/XS.pkl')
for k,v in(('CBB','m'),('WCBB','w')):
    q=X[X.lg==v]; S[k]=pd.DataFrame(dict(s=q.s.str[:4].astype(int)+1,dt=pd.to_datetime(q.day),h=q.h.astype(str),a=q.a.astype(str),hs=N(q.hs),as_=N(q.as_),post=False,mlh_c=N(q.mlh),mla_c=N(q.mla),sp=N(q.cs),neu=q.neu.astype(bool),conf=q.conf.astype(bool)))
f=pd.read_pickle('/home/claude/wn/F18.pkl'); S['WNBA']=pd.DataFrame(dict(s=f.s,dt=pd.to_datetime(f.date,utc=True,errors='coerce').dt.tz_localize(None),h=f.h.astype(str),a=f.a.astype(str),hs=N(f.hs),as_=N(f.as_),post=f.type.astype(str).eq('3'),mlh_c=N(f.cmh),mla_c=N(f.cma),mlh_o=N(f.omh),mla_o=N(f.oma),sp=N(f.cs)))
S['CBASE']=pd.concat([lh(f'/tmp/lh/college-baseball_{y}.jsonl.gz',None) for y in(2022,2023,2024,2025,2026)])
R=[]
for y in(2023,2024,2025,2026):
    l=json.load(open(f'/tmp/ml/cl{y}.json'))['games']
    for j in json.load(open(f'/tmp/ml/nc{y}.json'))['games']:
        if j[2]!='final': continue
        L=l.get(str(j[0])) or [None]*4; L=list(L)+[None]*4; R.append((y,j[1],j[3],j[6],j[4],j[7],L[2],L[3],L[0]))
C=pd.DataFrame(R,columns='s dt h a hs as_ mlh_c mla_c sp'.split()); C['dt']=pd.to_datetime(C.dt.astype(str).str[:10]); S['MLB']=pd.concat([lh(f'/tmp/lh/main_mlb_{y}.jsonl.gz') for y in(2022,2023,2024,2025,2026)]); S['CLAX']=C.assign(post=False)
for k,q in S.items():
    for c in('mlh_c','mla_c','mlh_o','mla_o','sp','hs','as_'): q[c]=N(q[c]) if c in q else np.nan
    for c in('neu','conf','post'): q[c]=q[c].fillna(False).astype(bool) if c in q else False
    q=q[q.hs.notna()&q.as_.notna()&q.dt.notna()].sort_values('dt').reset_index(drop=True); S[k]=q
    for w in'co':
        I=im(q['mlh_'+w])+im(q['mla_'+w]); ok=(q['mlh_'+w].abs()>=100)&(q['mla_'+w].abs()>=100)&(I>1)&(I<1.14); q.loc[~ok,['mlh_'+w,'mla_'+w]]=np.nan
    m=q.hs-q.as_; t=q.mlh_c.notna()&(m!=0); u=np.where(m>0,pay(q.mlh_c),-1.)[t]; v=np.where(m<0,pay(q.mla_c),-1.)[t]
    print(k,len(q),'priced close',int(q.mlh_c.notna().sum()),'open',int(q.mlh_o.notna().sum()),'blind home %+.1f road %+.1f'%(100*u.mean(),100*v.mean()),q[q.mlh_c.notna()].groupby('s').size().to_dict())
pd.to_pickle(S,'/tmp/ml/ALL.pkl')
