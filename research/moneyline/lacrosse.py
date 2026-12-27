exec(open('/tmp/ml/t.py').read().split("if __name__=='__main__':")[0])
import subprocess
R=[]
for y in(2023,2024,2025,2026):
    l=json.load(open(f'/tmp/ml/cl{y}.json'))['games']; G=json.load(open(f'/tmp/ml/nc{y}.json'))['games']
    for j in G:
        L=l.get(str(j[0]))
        if L and j[2]=='final' and None not in L[:1]: R.append((y,j[4],j[7],*[L[0]],*(L[2:4] if len(L)>=4 else (None,None))))
C=pd.DataFrame(R,columns='s x y sp a b'.split()); C['a']=N(C.a);C['b']=N(C.b)
# spread is the home team's; which score column is home? the one whose margin goes against the spread
for nm,m in(('first is home',C.x-C.y),('second is home',C.y-C.x)): print(nm,np.corrcoef(m.astype(float),-C.sp.astype(float))[0,1])
hm=(C.x-C.y) if np.corrcoef((C.x-C.y).astype(float),-C.sp.astype(float))[0,1]>0 else C.y-C.x
fav=C[(C.sp<=-3)]; print('home fav ML first col negative share',(fav.a<0).mean())
hc,ac=('a','b') if (fav.a<0).mean()>.5 else('b','a')
C=C.assign(m=hm.astype(float),ml=C[hc],oml=C[ac]); I=pd.Series(im(C.ml)+im(C.oml)); print(len(C),I.describe().round(3).to_dict())
rep('Lacrosse home underdog',C[C.sp>0][['s','m','ml','oml','sp']])
Q=C[C.sp<0].copy(); Q=Q.assign(m=-Q.m,sp=-Q.sp,t=Q.ml); Q['ml']=Q.oml; Q['oml']=Q.t; rep('Lacrosse road underdog',Q[['s','m','ml','oml','sp']])
# NLL
R=[]
for y in('2024-25','2025-26','2026-27'):
    d=json.loads(subprocess.run(['git','-C','/home/claude/nbaprops','show',f'origin/props-site:nll/lines-{y}.json'],capture_output=True,text=True).stdout); res=(d.get('results') or {}).get('games',{}); seen=set()
    for s in d['snapshots']:
        k=(s['game'],str(s.get('start'))[:10])
        r=res.get(s['game']); m=s.get('moneyline') or {}
        if s.get('live') or k in seen or not r or not r.get('final') or not m.get('away'): continue
        if str(r.get('start'))[:10]!=k[1]: continue
        seen.add(k); f=r['final']; sp=(s.get('spread') or {}).get('away') or [None]; sp=sp[0] if isinstance(sp,list) else sp
        R.append((y,f['away']-f['home'],m['away'],m['home'],sp if sp is not None else (1.5 if m['away']>m['home'] else -1.5)))
Z=pd.DataFrame(R,columns='s m ml oml sp'.split()); Z['ml']=N(Z.ml); Z['oml']=N(Z.oml); Z['sp']=N(Z.sp); print('NLL',len(Z)); rep('NLL road underdog',Z[Z.ml>Z.oml])
# NHL 2011-2021 with openers
n=pd.DataFrame(json.load(open('/tmp/ml/nhl.json'))); n['dt']=pd.to_datetime(n.date.astype(float).astype(int).astype(str),errors='coerce'); n=n[n.dt.notna()].sort_values('dt'); print(n.season.value_counts().sort_index().to_dict())
la={};hr=[];ar=[]
for r in n.itertuples():
    for t,o in((r.home_team,hr),(r.away_team,ar)): p=la.get((r.season,t)); o.append((r.dt-p).days-1 if p is not None else np.nan)
    la[(r.season,r.home_team)]=la[(r.season,r.away_team)]=r.dt
n['hr']=hr;n['ar']=ar;n['margin']=N(n.home_final)-N(n.away_final);n['z']=0.;n['s']=n.season
for nm,q,h in(('NHL rested home vs road b2b 2011-21',n[(n.ar==0)&(n.hr>=1)],1),('NHL rested road vs home b2b 2011-21',n[(n.ar>=2)&(n.hr==0)],-1)):
    for w in('open','close'):
        D=rep(f'{nm} {w}',side(q,h,f'home_{w}_ml',f'away_{w}_ml','z',s='s')); print('   ',D.groupby('s').u.agg(['size','sum']).round(1).T.to_string())
