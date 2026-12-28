import sys; sys.path.insert(0,'hp')
from grade import *; from hoops import nm
import glob
L=pd.read_pickle('hp/LN.pkl'); L=L[L.s!='2021-22']; L['gid']=L.gid.astype(str); L['aid']=L.aid.astype(float).astype(int)
bx=[]
for y in range(2023,2028):
    p=pd.read_parquet(f'hp/p{y}.parquet'); g='gid' if 'gid' in p else 'game_id'; a='aid' if 'aid' in p else 'athlete_id'; p=p.dropna(subset=[a]); p=p[p.minutes>0]
    three='three_point_field_goals_made'; bx.append(pd.DataFrame(dict(gid=p[g].astype(float).astype(int).astype(str),aid=p[a].astype(float).astype(int),Points=p.points,Rebounds=p.rebounds,Assists=p.assists,Blocks=p.blocks,Steals=p.steals,Turnovers=p.turnovers,T3=p[three])))
B=pd.concat(bx).rename(columns={'T3':'3-pointers'}).drop_duplicates(['gid','aid']); B['Pts+Reb']=B.Points+B.Rebounds; B['Pts+Ast']=B.Points+B.Assists; B['Pts+Reb+Ast']=B['Pts+Reb']+B.Assists; B['Reb+Ast']=B.Rebounds+B.Assists; B['Stl+Blk']=B.Steals+B.Blocks
M=B.melt(['gid','aid'],var_name='mkt',value_name='act'); L=L.merge(M,on=['gid','aid','mkt']); L['act']=L.act.astype(float); L=L[L.line.notna()&L.act.notna()]
L=L.drop_duplicates(['gid','aid','mkt','book','when']); L.to_pickle('bk/LA.pkl')
# compare every book with the median of the others, same player and game
L['med']=L.groupby(['gid','aid','mkt','when']).line.transform('median'); L['nb']=L.groupby(['gid','aid','mkt','when']).line.transform('size')
L['ae']=(L.act-L.line).abs(); L['aem']=(L.act-L.med).abs(); u=L.u.between(-250,250); L['ru']=np.where(u,np.where(L.act<L.line,pay(L.u.fillna(-110).values),np.where(L.act>L.line,-1,0)),np.nan); o=L.o.between(-250,250); L['ro']=np.where(o,np.where(L.act>L.line,pay(L.o.fillna(-110).values),np.where(L.act<L.line,-1,0)),np.nan)
L['far']=((L.line-L.med).abs()>=np.maximum(1,.2*L.med)); L['oth']=L.nb>=3
r=[]
for k,g in L.groupby(['s','mkt','book','when']):
    if len(g)<250: continue
    h=g[g.oth]; r.append((*k,len(g),g.ae.mean(),(h.ae.mean()/h.aem.mean() if len(h)>100 else np.nan),100*h.far.mean() if len(h)>100 else np.nan,100*g.ru.mean(),100*g.ro.mean()))
T=pd.DataFrame(r,columns='s mkt book when n mae ratio far under over'.split()); T.to_pickle('bk/scan.pkl')
pd.set_option('display.width',220); P=T.pivot_table(index=['s','mkt','book'],columns='when',values=['n','mae','ratio','far','under','over']); 
P.columns=[a+'_'+b[0] for a,b in P.columns]; P['drop']=P.mae_c/P.mae_o
bad=P[(P.ratio_o<.97)|(P.ratio_c<.97)|(P.far_o>12)|(P.far_c>12)|(P.under_o.abs()>9)|(P.under_c.abs()>9)|(P.over_o>5)|(P.over_c>5)|(P['drop']<.95)]
print(len(P),'groups; suspicious',len(bad)); print(bad.round(2).to_string())
print(P[~P.index.isin(bad.index)].groupby(['s','book']).size().unstack(0).fillna(0).astype(int).to_string())
