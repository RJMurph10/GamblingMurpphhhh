import sys; sys.path.insert(0,'/home/claude/hp'); import json,glob,pandas as pd,numpy as np
from hoops import nm
imp=lambda a:np.where(a<0,-a/(100-a),100/(100+a)); pay=lambda a:np.where(a<0,100/-a,a/100)
R=[]
for f in glob.glob('/tmp/wx/wnba/closed/*.json'):
    g=json.load(open(f)); g=g[0] if isinstance(g,list) else g
    for r in g['props']:
        if r[4] is not None and r[5] is not None: R.append((str(g['id']),g['date'],nm(r[0]),r[0],r[1],r[2],r[3],float(r[4]),float(r[5]),r[6] if len(r)>6 else None,g['home']['abbr']))
C=pd.DataFrame(R,columns='gid date k pl tm mkt line o u opn homeab'.split()).drop_duplicates(['gid','k','mkt'])
P=pd.concat([pd.read_parquet(f'/home/claude/wn/p{y}.parquet') for y in range(2023,2027)],ignore_index=True)
P['gid']=P.game_id.astype(str); P['k']=P.athlete_display_name.map(nm); N=lambda c:pd.to_numeric(P[c],errors='coerce').fillna(0)
P['m']=N('minutes'); P['Points']=N('points'); P['Rebounds']=N('rebounds'); P['Assists']=N('assists'); P['3-pointers']=N('three_point_field_goals_made'); P['a3']=N('three_point_field_goals_attempted'); P['fga']=N('field_goals_attempted'); P['Steals']=N('steals'); P['Blocks']=N('blocks'); P['orb']=N('offensive_rebounds')
P['Pts+Reb']=P.Points+P.Rebounds; P['Pts+Ast']=P.Points+P.Assists; P['Reb+Ast']=P.Rebounds+P.Assists; P['Pts+Reb+Ast']=P.Points+P['Reb+Ast']
MK=['Points','Rebounds','Assists','3-pointers','Pts+Reb','Pts+Ast','Reb+Ast','Pts+Reb+Ast']
P=P[P.m>0].drop_duplicates(['gid','athlete_id']).sort_values('game_date_time').reset_index(drop=True); P["dt"]=pd.to_datetime(P.game_date_time,utc=True)
G=P.groupby(['season','athlete_id']); P['n']=G.cumcount()
for c in MK+['m','a3','fga']:
    s=G[c].shift(); P['av_'+c]=s.groupby([P.season,P.athlete_id]).expanding().mean().reset_index([0,1],drop=True); P['l5_'+c]=s.groupby([P.season,P.athlete_id]).rolling(5,min_periods=3).mean().reset_index([0,1],drop=True)
P['st']=N('starter') if P.starter.dtype!=bool else P.starter.astype(int); P['sd3']=G['3-pointers'].shift().groupby([P.season,P.athlete_id]).expanding().std().reset_index([0,1],drop=True)
T=P.groupby(['season','gid','dt','team_abbreviation','opponent_team_abbreviation'])[['a3','3-pointers','Rebounds','Assists','Points','fga']].sum().reset_index().sort_values('dt')
O=T.groupby(['season','opponent_team_abbreviation'])   # allowed by the opponent
for c in('a3','3-pointers','Rebounds','Assists'): T['al_'+c]=O[c].transform(lambda s:s.shift().expanding(5).mean())
T['rest']=T.groupby(['season','team_abbreviation']).dt.diff().dt.total_seconds()/86400
P=P.merge(T[['gid','team_abbreviation','al_a3','al_3-pointers','al_Rebounds','al_Assists','rest']],on=['gid','team_abbreviation'])
L=pd.read_pickle('/home/claude/wn/L18.pkl'); L['gid']=L.gid.astype(str)
X=C.merge(P.drop(columns=['season_type','game_date']),on=['gid','k']); X['s']=X.season
X['act']=0.; X['avg']=np.nan; X['l5']=np.nan
for m in MK: i=X.mkt==m; X.loc[i,'act']=X.loc[i,m].astype(float); X.loc[i,'avg']=X.loc[i,'av_'+m]; X.loc[i,'l5']=X.loc[i,'l5_'+m]
X=X[X.o.abs().between(100,400)&X.u.abs().between(100,400)].copy(); X=X.merge(L[['gid','cs','ct','os','ot']].drop_duplicates('gid'),on='gid',how='left')
X['vig']=imp(X.o)+imp(X.u); X['home']=X.home_away=='home'; X['mon']=pd.to_datetime(X.date).dt.month
X['pu']=np.where(X.act==X.line,0,np.where(X.act<X.line,pay(X.u),-1.)); X['po']=np.where(X.act==X.line,0,np.where(X.act>X.line,pay(X.o),-1.)); X['gap']=1-X.avg/X.line
X=X[X.vig.between(1.0,1.2)]
def g(p,x):
    if not len(p): return '-'
    a=p.groupby(x.gid).agg(['sum','size']); m=p.mean(); se=(((a['sum']-m*a['size'])**2).sum())**.5/len(p)
    return f"{(p>0).sum()}-{(p<0).sum()} {p.sum():+.1f}u {100*m:+.1f}% t{m/se if se else 0:+.1f} "+' '.join(f"{int(s)%100}:{v.sum():+.1f}({len(v)})" for s,v in p.groupby(x.s))
