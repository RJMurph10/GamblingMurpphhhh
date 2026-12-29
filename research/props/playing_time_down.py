import sys; sys.path.insert(0,'hp')
from grade import *; from hoops import nm
import json,glob
# ---- WNBA: every rebound under on file + the star rule's picks from the calendar
fr=[]
for y in range(2023,2027):
    p=pd.read_parquet(f'wn/p{y}.parquet'); p=p[p.minutes.fillna(0)>0]; p['s']=str(y); fr.append(p[['s','game_id','athlete_id','athlete_display_name','game_date','minutes','rebounds','assists','points']])
P=pd.concat(fr).sort_values(['game_date','game_id']); out=[]
for (a),g in P.groupby('athlete_id'):
    w=m=0.; h=[]; last=None
    for r in g.itertuples():
        out.append((r.game_id,a,(m/w if w else np.nan),np.mean(h[-3:]) if len(h)>=3 else np.nan,len(h))); w=w*.88+1; m=m*.88+r.minutes; h.append(r.minutes)
U=pd.DataFrame(out,columns='gid aid em l3 n'.split()).merge(P.rename(columns={'game_id':'gid','athlete_id':'aid'}),on=['gid','aid']); U['gid']=U.gid.astype(str); U['pl']=U.athlete_display_name; U['k']=U.pl.map(nm); U['mt']=U.l3-U.em
W=pd.read_pickle('multi/wnba.pkl'); W['gid']=W.gid.astype(str); W['k']=W.pl.map(nm); W=W[W.side.eq('under')|~W.side.isin(['over','under'])].drop_duplicates(['gid','k','mkt']); W['p']=np.where(W.act<W.line,pay(W.u.fillna(-110).values),np.where(W.act>W.line,-1.,0)); W['win']=(W.act<W.line)*1.; W['be']=imp(W.u.fillna(-110).values); W=W[W.act!=W.line]
W=W.merge(U[['gid','k','em','l3','mt','n','aid']].rename(columns={'n':'gn'}),on=['gid','k'])
print('## WNBA'); 
for mk in('Rebounds','Points','Assists','Reb+Ast','Pts+Reb+Ast'):
    q=W[W.mkt==mk]
    for a,b in((-40,-4),(-4,4),(4,40)): rep(f'all {mk} unders mt {a}..{b}',q[(q.mt>a)&(q.mt<=b)])
C=[]
for y in range(2024,2027):
    for r in json.load(open(f'nbaprops/public/data/past-bets/{y}.json'))['bets']:
        if r[5]=='wnba-reb': C.append((str(r[1])[:4],str(r[2]),nm(r[10]),r[6],r[8],r[9],r[12],r[13]))
C=pd.DataFrame(C,columns='s gid k mkt line u v p'.split()).merge(U[['gid','k','mt','em','l3']],on=['gid','k'],how='left'); C['win']=(C.v>0)*1.; C['be']=imp(C.u.values)
print('star picks matched',C.mt.notna().mean())
for a,b in((-40,-6),(-40,-4),(-40,-3),(-4,-2),(-2,2),(2,4),(4,40)): rep(f'WNBA star mt {a}..{b}',C[(C.mt>a)&(C.mt<=b)])
rep('WNBA star kept',C[~(C.mt<=-4)])
# ---- hockey
N=pd.read_pickle('nh/N.pkl'); H=pd.read_pickle('roi/nhl_Blocked.pkl'); H=H[H.side=='under']; H['day']=H.day.astype(str).str[:10]; NN=N.assign(day=N.day.astype(str).str[:10])[['k','day','tm','em','l3','l1']].drop_duplicates(['k','day','tm'])
print('## NHL',N.em.describe()[['mean','50%']].round(2).tolist()); H=H.drop(columns=['em']).merge(NN,on=['k','day','tm'],how='left') ; print('matched',H.l3.notna().mean()); H['mt']=H.l3-H.em
H['pc']=np.where(H.cu.notna(),np.where(H.act<H.cl,pay(H.cu.fillna(-110).values),np.where(H.act>H.cl,-1.,0)),np.nan)
for a,b in((-30,-2),(-2,-1),(-1,1),(1,2),(2,30)):
    q=H[(H.mt>a)&(H.mt<=b)]; rep(f'all block unders ice {a}..{b}',q); rep('   model picks 1+',q[q.e>.01])
