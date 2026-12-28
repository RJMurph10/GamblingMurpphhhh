import os,io,contextlib; os.chdir('/home/claude/ml')
with contextlib.redirect_stdout(io.StringIO()):
    s=open('rules.py').read(); exec(s[:s.index("H1=[")])
import json,glob,itertools
g=pd.read_pickle('/home/claude/mb/G3.pkl'); FX={'NYY':'NYA','NYM':'NYN','CHW':'CHA','CWS':'CHA','CHC':'CHN','LAD':'LAN','SF':'SFN','SD':'SDN','STL':'SLN','KC':'KCA','TB':'TBA','LAA':'ANA','WSH':'WAS','OAK':'ATH','AZ':'ARI'}; fx=lambda t:FX.get(t,t)
key={}
for r in g[g.season>=2024].itertuples(): key.setdefault((fx(r.home),fx(r.away),int(r.hr),int(r.ar)),[]).append((r.date,r.Index))
M={};TM={}
for y in(2024,2025,2026):
    for l in open(f'h{y}.jsonl'):
        j=json.loads(l)
        if j.get('seasonType')!=2 or not j.get('final'): continue
        d=(pd.Timestamp(j['date'])-pd.Timedelta(hours=5)).tz_localize(None).normalize(); c=[i for dt,i in key.get((fx(j['home']['abbr']),fx(j['away']['abbr']),j['home']['score'],j['away']['score']),[]) if abs((dt-d).days)<=1]
        if c:
            M[str(j['id'])]=c[0]
            for v in j['box'].values(): TM[(str(j['id']),nm(v['n']))]=v['tm']==j['home']['abbr']
# rosters: hand, and id by name+team+season
RO=[]
for y in(2024,2025,2026):
    for f in glob.glob(f'/home/claude/mb/retrosheet/seasons/{y}/*.ROS'):
        for l in open(f,encoding='latin-1'):
            p=l.strip().split(','); 
            if len(p)>=6: RO.append((y,fx(p[5]),p[0],nm(p[2]+' '+p[1]),p[3],p[4]))
RO=pd.DataFrame(RO,columns='s team rid k bats throws'.split()).drop_duplicates(['s','team','k']); print('rosters',len(RO)); TH=dict(zip(RO.rid,RO.throws))
# league-relative batter traits, from earlier plate appearances only (two-season decayed)
pa=pd.read_parquet('/home/claude/mb/pa.parquet'); pa=pa[pa.season>=2022]; pa['date']=pd.to_datetime(pa.game_id.str[3:11]); pa['gbx']=(pa.bt=='G')*1.;pa['ip']=pa.bt.isin(['G','F','L','P'])*1.; pa['kk']=(pa.outcome=='K')*1.;pa['bbx']=pa.outcome.isin(['BB','HBP'])*1.;pa['hh']=pa.outcome.isin(['1B','2B','3B','HR'])*1.;pa['xb']=pa.outcome.isin(['2B','3B','HR'])*1.; pa['one']=1.
C=['one','gbx','ip','kk','bbx','hh','xb','sw','pn']; bd=pa.groupby(['batter','date'])[C].sum().reset_index().sort_values('date'); cs=bd.groupby('batter')[C].cumsum()-bd[C]; bd[C]=cs; L=pa[C].mean(); n0=120
T=pd.DataFrame({'rid':bd.batter,'date':bd.date,'b_pa':bd.one,'b_gb':(bd.gbx+n0*L.gbx)/(bd.ip+n0*L.ip),'b_k':(bd.kk+n0*L.kk)/(bd.one+n0),'b_bb':(bd.bbx+n0*L.bbx)/(bd.one+n0),'b_h':(bd.hh+n0*L.hh)/(bd.one+n0),'b_xb':(bd.xb+n0*L.xb)/(bd.one+n0),'b_sw':(bd.sw+n0*L.sw)/(bd.pn+n0*L.pn),'b_pn':(bd.pn+n0*L.pn)/(bd.one+n0)})
# team patience/contact, earlier games this season
pa['team']=np.where(pa.top==1,None,None)
def attach(Q):
    Q=Q.drop(columns=[c for c in('i',) if c in Q]).copy(); Q['i']=Q.gid.map(M); Q=Q[Q.i.notna()]; Q['i']=Q.i.astype(int); Q['hm']=[TM.get((a,b)) for a,b in zip(Q.gid,Q.k)]; Q=Q[Q.hm.notna()]; Q['hm']=Q.hm.astype(bool); G=g.loc[Q.i].reset_index(drop=True); Q=Q.reset_index(drop=True); h=Q.hm.values
    own=lambda a,b:np.where(h,G[b],G[a]); Q['date_']=G.date.values; Q['team_']=pd.Series(own('away','home')).map(fx).values; Q['opp_']=pd.Series(own('home','away')).map(fx).values
    return Q,G,h
X,GX,hx=attach(X); Y,GY,hy=attach(Y); pd.to_pickle((X,GX,hx,Y,GY,hy,RO,TH,T),'/home/claude/mb/t1.pkl'); print(len(X),len(Y),X.groupby('s').size().to_dict(),Y.groupby('s').size().to_dict())
