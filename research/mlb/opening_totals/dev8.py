from lib import *
import json,sys
exec(open('/home/claude/mb/dev2.py').read().split("if __name__")[0].replace("G2.pkl","G3.pkl"))
g['T']=g.ar+g.hr; F=SETS['mkt,wx,v3']
Z=pd.read_pickle('/home/claude/ml/Zm.pkl'); print(Z.groupby(['mkt','s']).size().unstack().to_string())
fixn={'NYY':'NYA','NYM':'NYN','CHW':'CHA','CWS':'CHA','CHC':'CHN','LAD':'LAN','SF':'SFN','SD':'SDN','STL':'SLN','KC':'KCA','TB':'TBA','LAA':'ANA','WSH':'WAS','OAK':'ATH','AZ':'ARI'}; fx=lambda t:fixn.get(t,t)
key={}
for r in g[g.season>=2024].itertuples(): key.setdefault((fx(r.home),fx(r.away),int(r.hr),int(r.ar)),[]).append((r.date,r.Index))
sys.path.insert(0,'/home/claude/hp'); from hoops import nm
M={};TM={}
for y in(2024,2025,2026):
    for l in open(f'/home/claude/ml/h{y}.jsonl'):
        j=json.loads(l)
        if j.get('seasonType')!=2 or not j.get('final'): continue
        d=(pd.Timestamp(j['date'])-pd.Timedelta(hours=5)).tz_localize(None).normalize(); c=[i for dt,i in key.get((fx(j['home']['abbr']),fx(j['away']['abbr']),j['home']['score'],j['away']['score']),[]) if abs((dt-d).days)<=1]
        if c:
            M[str(j['id'])]=c[0]
            for v in j['box'].values(): TM[(str(j['id']),nm(v['n']).replace(' ',''))]=v['tm']==j['home']['abbr']
Z['i']=Z.gid.astype(str).map(M); Z=Z[Z.i.notna()].copy(); Z['hm']=[TM.get((str(a),nm(b).replace(' ',''))) for a,b in zip(Z.gid,Z.k)]; Z=Z[Z.hm.notna()]; print('matched',len(Z))
G=g.loc[Z.i.astype(int)].reset_index(drop=True); Z=Z.reset_index(drop=True); hm=Z.hm.astype(bool).values
mdl=.17*(G.mk0)+.47*0+0; 
Z['wx']=G.wxm.values; Z['tc']=G.tc.values
line=G.c_ft; mk=G.mk0+G.wxm
# full-game gap versus the close (what a prop bettor sees that day) and the weather-only piece
Z['gap']=(.165*(G.mk0-line)+.466*G.wxm+.053*(G.m_v3-line)).values; Z['mv']=(G.c_ft-G.o_ft).values
pit=Z.mkt.str.contains('itcher|Outs|outs|allowed|Earned',case=False)
res=[]
def side(k,o,lab,th=1):
    z=Z[k]; pr=np.where(o,z.pr_over,z.pr_under); u=np.where(o,z.p_over,z.p_under).astype(float); ok=np.isfinite(u)&np.isfinite(pr)&(pr>=-200); u=u[ok];s=z.s.values[ok]
    if len(u)<80: return
    yrs=[u[s==y].sum() for y in(2024,2025,2026)]; res.append((lab,len(u),(u>0).sum(),(u<0).sum(),u.sum(),100*u.mean(),u.mean()/u.std()*len(u)**.5,*yrs))
for m in sorted(Z.mkt.unique()):
    a=Z.mkt.eq(m)
    side(a,True,f'{m} | all over'); side(a,False,f'{m} | all under')
    for sig in('gap','wx','mv'):
        v=Z[sig]; hi,lo=v[a].quantile(.85),v[a].quantile(.15)
        side(a&(v>=hi),True,f'{m} | {sig} high -> over'); side(a&(v<=lo),False,f'{m} | {sig} low -> under'); side(a&(v>=hi),False,f'{m} | {sig} high -> under'); side(a&(v<=lo),True,f'{m} | {sig} low -> over')
r=pd.DataFrame(res,columns='rule n w l u roi t y24 y25 y26'.split()).round(1); r['up']=(r[['y24','y25','y26']]>0).sum(1); print(r[r.rule.str.contains('all ')].to_string()); print(r[~r.rule.str.contains('all ')].sort_values('t',ascending=False).head(25).to_string()); print(len(r))
Z.to_pickle('/home/claude/mb/ZG.pkl')
