import pandas as pd,numpy as np,json,warnings; warnings.filterwarnings('ignore')
from collections import defaultdict
R=pd.DataFrame([json.loads(l) for l in open('raw/meta.jsonl')]); R=R[R.teams.notna()]; R['gid']=R.id
L=pd.read_pickle('L18.pkl'); L['gid']=L.gid.astype(str)
for c in 'hs as_ os ot cs ct cmh cma'.split(): L[c]=pd.to_numeric(L[c],errors='coerce')
# 1) second book
C=[]
for r in R.itertuples():
    for p in r.pc or []:
        if p.get('overUnder') and p.get('spread') is not None and r.s<=2022: C.append((r.gid,p['provider']['name'],p['spread'],p['overUnder'],(p.get('homeTeamOdds') or {}).get('moneyLine'),(p.get('awayTeamOdds') or {}).get('moneyLine')))
C=pd.DataFrame(C,columns='gid bk zs zt zmh zma'.split()).merge(L,on='gid'); C['m']=C.hs-C.as_; C['T']=C.hs+C.as_; print('second book games',C.groupby('s').size().to_dict(),'same spread',round((C.zs==C.cs).mean(),2),'same total',round((C.zt==C.ct).mean(),2),'avg gap spread',round((C.zs-C.cs).abs().mean(),2),'total',round((C.zt-C.ct).abs().mean(),2))
print('miss: saved',round((C.m+C.cs).abs().mean(),2),round((C['T']-C.ct).abs().mean(),2),'Caesars',round((C.m+C.zs).abs().mean(),2),round((C['T']-C.zt).abs().mean(),2))
P=pd.DataFrame(json.load(open('/tmp/hc-out.json'))['w'],columns='gid pm pp pt best'.split()); Q=C.merge(P,on='gid')
for l,t in(('saved close','ct'),('Caesars','zt')):
    e=Q.pt-Q[t]; k=(e.abs()>=3)&(Q['T']!=Q[t]); w=(np.sign(e)==np.sign(Q['T']-Q[t]))[k]; print('star totals rule vs',l,int(w.sum()),int((~w).sum()),round(w.mean()*100,1),{int(s):f'{int(v.sum())}-{int((~v).sum())}' for s,v in w.groupby(Q.s[k])})
C[['gid','s','bk','zs','zt','zmh','zma']].to_csv('wnba-second-book-2020-22.csv',index=False)
g=C[(C.zt-C.ct).abs()>=2]; print('books 2+ apart on total',len(g),'over at the lower number',round((g['T']>g[['zt','ct']].min(axis=1)).mean()*100,1),'under at the higher',round((g['T']<g[['zt','ct']].max(axis=1)).mean()*100,1))
# 2) referees: walk-forward crew tendencies
TB=pd.concat([pd.read_parquet(f'tb{y}.parquet') for y in range(2013,2027)]); TB['gid']=TB.game_id.astype(str); fc=[c for c in TB.columns if 'foul' in c.lower()]; print(fc); num=lambda c:pd.to_numeric(TB[c],errors='coerce'); F='fouls' if 'fouls' in TB else 'total_fouls' if 'total_fouls' in TB else fc[0]; TB['f']=num(F); TB['fta']=num('free_throws_attempted') if 'free_throws_attempted' in TB else np.nan; TB['pts']=num('team_score'); G=TB.groupby('gid').agg(f=('f','sum'),fta=('fta','sum'),pts=('pts','sum'),hm=('team_home_away','size')); 
R=R.merge(G,on='gid',how='left').merge(L[['gid','hs','as_','cs','ct','ot','os']],on='gid',how='left').sort_values('date'); acc=defaultdict(lambda:defaultdict(float)); X=[]; lg=defaultdict(lambda:[0.,0.,0.,1e-9])
for r in R.itertuples():
    q=lg['x']; mf,mt,mp=q[0]/q[3],q[1]/q[3],q[2]/q[3]; o=r.off or []
    if len(o)>=3 and q[3]>150:
        v=lambda k:np.mean([acc[z][k]/(acc[z]['n']+30) for z in o]); X.append((r.gid,r.s,np.mean([min(acc[z]['n'],200) for z in o]),v('f'),v('fta'),v('p'),v('ov'),v('h'),r.f-mf if r.f==r.f else np.nan,r.fta-mt if r.fta==r.fta else np.nan))
    if r.f==r.f and r.f>10 and r.pts>80:
        for z in o:
            a=acc[z]; a['n']+=1; a['f']+=r.f-mf if q[3]>50 else 0; a['fta']+=(r.fta-mt) if q[3]>50 else 0; a['p']+=r.pts-mp if q[3]>50 else 0
            if r.ct==r.ct: a['ov']+=r.hs+r.as_-r.ct; a['h']+=r.hs-r.as_+r.cs
        for i,val in enumerate((r.f,r.fta,r.pts,1.)): q[i]=q[i]*.995+val
X=pd.DataFrame(X,columns='gid s n rf rfta rp rov rh f fta'.split()).merge(L[['gid','hs','as_','cs','ct','ot']],on='gid'); X['T']=X.hs+X.as_; X['r']=X['T']-X.ct; X['m']=X.hs-X.as_+X.cs; print('ref games with lines',len(X),'crew foul tendency predicts fouls: corr',round(X[['rf','f']].corr().iloc[0,1],3),'free throws',round(X[['rfta','fta']].corr().iloc[0,1],3)); 
for k in('rf','rfta','rp','rov'): print('crew',k,'vs total minus line corr',round(X[[k,'r']].corr().iloc[0,1],3))
print('crew home lean vs home cover corr',round(X[['rh','m']].corr().iloc[0,1],3))
def r_(l,k,side):
    z=X[k&(X.r!=0)&X.r.notna()]; w=(z.r>0) if side=='over' else (z.r<0); print(f'  {l:34s} {side} {int(w.sum())}-{int((~w).sum())} {w.mean()*100:.1f}% {(w.mean()*210/110-1)*100:+.1f}% |',' '.join(f"{int(s)%100}:{(v.mean()*210/110-1)*100:+.0f}({len(v)})" for s,v in w.groupby(z.s)))
for k,l in(('rfta','free-throw crews'),('rf','foul-heavy crews'),('rov','crews whose games go over')):
    q=X[k].rank(pct=True) if False else X.groupby('s')[k].rank(pct=True); r_(f'top 20% {l}',q>.8,'over'); r_(f'bottom 20% {l}',q<.2,'under')
X.to_pickle('ref.pkl')
i=pd.read_parquet('injuries2026.parquet'); print('injury snapshots',i.as_of_date.nunique(),i.as_of_date.min(),i.as_of_date.max(),'dated',i.injury_date.min(),i.injury_date.max())
