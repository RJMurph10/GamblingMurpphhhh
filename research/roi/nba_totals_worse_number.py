import pandas as pd,numpy as np
G=pd.read_csv('/home/claude/nbaprops/research/nba/data/games.csv'); G=G[(G.season>=2021)&(G.season<=2022)][['season','date','home','away','home_pts','away_pts','total_open','total_close']]
E=pd.concat([pd.read_csv(f'o{y}.csv') for y in(2023,2024,2025,2026)]); E=E[E.season_type.isin([2,3])]
M={'GS':'GSW','NY':'NYK','NO':'NOP','SA':'SAS','UTAH':'UTA','WSH':'WAS'}; E['home']=E.home.replace(M);E['away']=E.away.replace(M)
B=E[E.book==100].drop_duplicates('id').set_index('id').combine_first(E[E.book==58].drop_duplicates('id').set_index('id')).reset_index()
d=pd.to_datetime(B.date,utc=True)-pd.Timedelta(hours=5); B['date']=d.dt.strftime('%Y-%m-%d'); B['season']=np.where(d.dt.month>=8,d.dt.year,d.dt.year-1); B['total_close']=B.total_close.fillna(B.total)
G=pd.concat([G,B[G.columns]]); G=G[G.home_pts.notna()&(G.home_pts>60)]; G['date']=pd.to_datetime(G.date); G=G.sort_values(['date','home']).reset_index(drop=True); cnt=pd.concat([G.home,G.away]).value_counts(); G=G[G.home.map(cnt).gt(100)&G.away.map(cnt).gt(100)].reset_index(drop=True)
src=open('/home/claude/nbaprops/research/nba/scripts/nba_totals_recency.py').read(); i=src.index('teams = sorted'); j=src.index('rows = []'); exec(src[i:j])
po=pd_=np.zeros(nT); pavg=100.; out=[]
for s,S in G.groupby('season'):
    for d in sorted(S.date.unique()):
        past=S[S.date<d]; t=S[S.date==d]
        if len(past):
            n=len(past)*2; age=(d-past.date).dt.days.values; w=np.exp(-age/15); rw=np.exp(-age/20); ar=(np.r_[past.home_pts*rw,past.away_pts*rw].sum())/(2*rw.sum()); avg=(pavg*60+ar*min(n,300))/(60+min(n,300)); off,de=fit(past,w,.7*po,.7*pd_,avg,8)
        else: off,de,avg=.7*po,.7*pd_,pavg
        h=t.home.map(T).values;a=t.away.map(T).values; p=2*avg+off[h]+de[a]+off[a]+de[h]; out.append(t.assign(p=p,n=len(past)))
    avg=np.r_[S.home_pts,S.away_pts].mean(); po,pd_=fit(S,np.ones(len(S)),np.zeros(nT),np.zeros(nT),avg,1); pavg=avg
D=pd.concat(out); D=D[(D.season>=2023)&D.total_open.notna()]; D['t']=D.home_pts+D.away_pts; e=D.p-D.total_open; s=np.sign(e); D.to_pickle('D.pkl')
R=lambda x:f"{(x>0).sum()}-{(x<0).sum()} {((x>0).sum()/1.1-(x<0).sum())/max(1,((x!=0)&x.notna()).sum())*100:+.1f}%"
m=e.abs()>=8; v=s*(D.t-D.total_open); c=s*(D.t-D.total_close); mv=s*(D.total_close-D.total_open)
print('8+ at opener',R(v[m]),{k:R(v[m&(D.season==k)]) for k in sorted(D.season.unique())},'close',R(c[m]),'avg move',mv[m].mean().round(2))
for k in(.5,1,2,3,4): print('number',k,'worse',R(v[m]-k))
for lo,hi in((-99,.1),(.1,1.6),(1.6,3.1),(3.1,99)): q=m&(mv>lo)&(mv<=hi); print('line moved toward us',lo,hi,'opener',R(v[q]),'close',R(c[q]))
ec=D.p-D.total_close; q=ec.abs()>=8; print('8+ off the close itself',R((np.sign(ec)*(D.t-D.total_close))[q]),{k:R((np.sign(ec)*(D.t-D.total_close))[q&(D.season==k)]) for k in sorted(D.season.unique())}); q=m&(s*ec>=8); print('8+ off both',R(c[q])); q=m&(s*ec<8); print('8+ at open, gone by close: at close',R(c[q]),'open',R(v[q]))
