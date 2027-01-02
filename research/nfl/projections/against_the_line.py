import pandas as pd,numpy as np,sys;sys.path.insert(0,'/tmp/fill');from blend import *
T=sys.argv[1]
nk=lambda s:s.astype(str).str.lower().str.replace(r'\s+(jr|sr|ii|iii|iv|v)\.?$','',regex=True).str.replace('[^a-z]','',regex=True)
A=pd.read_pickle('/tmp/all_nfl.pkl').copy();A['k']=nk(A.n);A['dd']=pd.to_datetime(A.d.astype(str),utc=True).dt.tz_localize(None).dt.normalize()
P=pd.read_pickle(f'/tmp/sharp/p_{T}.pkl');G=pd.read_csv('/home/claude/nfv/games.csv',low_memory=False)[['game_id','gameday']];P=P.merge(G,on='game_id');P['gd']=pd.to_datetime(P.gameday);P['k']=nk(P.nm);P['m']=P.m.str.replace('QB ','').replace({'Carries':'Carries','Rush yds':'Rush yds'})
q=A.merge(P.rename(columns={'both':'nw'})[['k','m','gd','game_id','gsis_id','nw','direct','role','er','act_','o_rbc','ov','wd','spos']],on=['k','m']);q=q[(q.dd-q.gd).abs()<=pd.Timedelta('1D')].drop_duplicates(['yr','d','n','m'])
bad=(q.act-q.act_).abs()>.5;print('matched',len(q),'/',len(A),'result disagrees',bad.sum());q=q[~bad]
# the site's number, scaled as calibrated on earlier seasons
q['cal']=q.mu
for (m,y),i in q.groupby(['m','yr']).groups.items():
    tr=q[(q.m==m)&(q.yr<y)]
    if len(tr):ks=np.arange(.6,1.15,.01);q.loc[i,'cal']=q.mu[i]*ks[np.argmin([(tr.act-c*tr.mu).abs().mean() for c in ks])]
q['av']=(q.nw+q.cal)/2;q['hl']=(q.nw+q.line)/2;q['hav']=(q.av+q.line)/2;q['hc']=(q.cal+q.line)/2
e=lambda v,c:(v.act-v[c]).abs().mean();pc=lambda v,c:f"{100*(e(v,c)/e(v,'line')-1):+5.1f}%"
def row(n,v):
    t=(v.act-v.cal).abs()-(v.act-v.nw).abs();c=t.groupby(v.game_id).agg(['sum','count']);se=np.sqrt(((c['sum']-t.mean()*c['count'])**2).sum())/len(t)
    print(f"{n:26s} n{len(v):5d} LINE {e(v,'line'):6.2f} site {e(v,'mu'):6.2f} | site {pc(v,'mu')} cal {pc(v,'cal')} new {pc(v,'nw')} avg {pc(v,'av')} | half-line: cal {pc(v,'hc')} new {pc(v,'hl')} | new beats cal z {t.mean()/se:+.1f}")
for (m,y),v in q.groupby(['m','yr']):row(f'{m} {y}',v)
for y in(2024,2025,2026):print(y,'average',{c:round(100*np.mean([e(v,c)/e(v,'line')-1 for _,v in q[(q.yr==y)&(q.m!='Pass TDs')].groupby('m')]),2) for c in('mu','cal','nw','av','hc','hl','hav')})
r=q[(q.yr>2024)&(q.spos=='RB')&(q.m=='Carries')];row('carries back out',r[r.o_rbc>=.15]);row('carries none out',r[r.o_rbc<.05]);r=q[(q.yr>2024)&(q.m=='Rec yds')];row('rec yds 15%+ tgts out',r[r.ov>=.15]);row('rec yds none',r[r.ov<.05])
q.to_pickle(f'/tmp/sharp/q_{T}.pkl')
