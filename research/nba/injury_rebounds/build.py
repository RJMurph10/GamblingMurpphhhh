import sys; sys.path.insert(0,'/home/claude/hp')
from hoops import load,nm
import pandas as pd,numpy as np
from collections import defaultdict
P=load([f'p{y}.parquet' for y in range(2023,2028)])
P['reb']=P.orb+P.drb
G=P.drop_duplicates(['gid','team_id'])[['gid','team_id','opponent_team_id','season','dt','game_date','team_abbreviation']].sort_values(['dt','gid'])
tg=defaultdict(list)      # (season,team)-> list of game dicts
box={k:g.set_index('aid')[['minutes','reb','posn','ast','points']].to_dict('index') for k,g in P.groupby(['gid','team_id'])}
hist=defaultdict(list); R=[]; name=dict(zip(P.aid,P.athlete_display_name.map(nm)))
TI={}
for t in G.itertuples():
    k=(t.season,t.team_id); past=tg[k]; b=box[(t.gid,t.team_id)]; L=past[-10:]
    al=defaultdict(list)
    for i,x in enumerate(L):
        for a,v in x.items(): al[a].append((i,v))
    reg={}
    if len(L)>=4:
        for a,v in al.items():
            m=np.mean([z[1]['minutes'] for z in v]); 
            if m>=18 and len(v)>=.3*len(L): reg[a]=dict(m=m,r=np.mean([z[1]['reb'] for z in v]),a=np.mean([z[1]['ast'] for z in v]),pos=v[-1][1]['posn'],gone=len(L)-1-v[-1][0],now=a in b)
    # longer absences: regulars this season by season average, for returns
    TI[(t.gid,t.team_id)]=(reg,len(past))
    for a,v in b.items():
        h=hist[(t.season,a)]; gap=None
        if h:
            lastidx=h[-1][0]; gap=(len(past)-1-lastidx) if h[-1][2]==t.team_id else None
        # games since last absence of 2+
        since=99
        idx=[z[0] for z in h if z[2]==t.team_id]
        if gap==0 and len(idx)>1:
            for j in range(len(idx)-1,0,-1):
                if idx[j]-idx[j-1]>1: since=len(idx)-j; miss=idx[j]-idx[j-1]-1; break
        miss=miss if since<99 else 0
        R.append((t.gid,t.team_id,t.opponent_team_id,a,name[a],gap,since,miss,len(h),np.mean([z[1]['minutes'] for z in h]) if h else np.nan,np.mean([z[1]['minutes'] for z in h[-5:]]) if h else np.nan,np.mean([z[1]['reb'] for z in h]) if h else np.nan,v['minutes'],v['reb'],v['posn']))
    for a,v in b.items(): hist[(t.season,a)].append((len(past),v,t.team_id))
    past.append(b)
F=pd.DataFrame(R,columns='gid tid opp aid k gap since miss ng avm m5 avr min_ reb pos'.split())
def ctx(r):
    reg,n=TI[(r.gid,r.tid)]; o,_=TI.get((r.gid,r.opp),({},0)); ob=lambda q,f:[a for a,z in q.items() if a!=r.aid and f(z)]
    if not reg: return (np.nan,)*9
    top=max((a for a in reg if a!=r.aid),key=lambda a:reg[a]['r'],default=None); otop=max(o,key=lambda a:o[a]['r'],default=None); pg=max((a for a in reg if a!=r.aid),key=lambda a:reg[a]['a'],default=None)
    st=lambda q,a: 'na' if a is None else ('in' if q[a]['now'] and q[a]['gone']==0 else 'back' if q[a]['now'] else 'out still' if q[a]['gone']>=1 else 'out new')
    big=lambda q:sum(1 for a,z in q.items() if a!=r.aid and z['pos']<=1 and z['m']>=18 and not z['now'] and z['gone']>=1)
    tk=sum(z['r'] for a,z in reg.items() if a!=r.aid and not z['now'] and z['gone']>=1); tn=sum(z['r'] for a,z in reg.items() if a!=r.aid and not z['now'] and z['gone']==0); bk=sum(z['r'] for a,z in reg.items() if a!=r.aid and z['now'] and z['gone']>=1)
    return (st(reg,top),st(o,otop),st(reg,pg),big(reg),big(o),tk,tn,bk,sum(1 for a,z in reg.items() if a!=r.aid and not z['now'] and z['gone']>=1))
C=[ctx(r) for r in F.itertuples()]; F[['top','otop','pg','bigout','obigout','rk','rn','rb','nout']]=pd.DataFrame(C,index=F.index)
b=pd.read_pickle('/home/claude/multi/nba.pkl'); b=b[b.mkt.isin(['Rebounds','Reb+Ast','Pts+Reb'])].copy(); b['gid']=b.gid.astype(str); b['k']=b.pl.map(nm); q=b.merge(F.drop_duplicates(['gid','k']),on=['gid','k'],how='left',suffixes=('','_f')); q=q[q.aid.notna()&q.p.notna()]; print('matched',len(q)/len(b),'act ok',(q[q.mkt=='Rebounds'].act==q[q.mkt=='Rebounds'].reb).mean()); q.to_pickle('/tmp/ri.pkl')
