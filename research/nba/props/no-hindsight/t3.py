from grade import *; LS=pd.read_pickle('LS.pkl'); K=pd.read_pickle('N_known.pkl'); import sys; H=pd.read_pickle(f'N_hr_{sys.argv[1]}.pkl'); HR=pd.read_pickle('HR.pkl'); MK=['Rebounds','Assists','Blocks','Points','3-pointers','Pts+Reb','Pts+Ast','Pts+Reb+Ast','Reb+Ast']; out=[]
for mk in MK:
    tr=table(LS,K,mk); tr=tr[tr.s!='2026-27']
    if mk=='Reb+Ast' : pass
    al,t=weights(tr); w=HR[HR.mkt==mk].merge(H[['gid','aid','at','em','ms','mh','n_'+mk,'a_'+mk,'outm']],on=['gid','aid','at']).rename(columns={'n_'+mk:'proj','a_'+mk:'act'}); w=w[(w.act!=w.line)&w.o.between(-180,160)&w.u.between(-180,160)].copy(); po,pu=imp(w.o),imp(w.u); w['beo'],w['beu']=po,pu; w=w[(po+pu)>1]; w['q']=w.beu/(w.beu+w.beo); w['y']=(w.act<w.line)*1.; w['cv']=.8*w.ms/w.em; out.append(bets(w.assign(mkt=mk),chance(w,al,t)))
X=pd.concat(out); X['hb']=(pd.to_datetime(X.date)-pd.to_datetime(X['at'])).dt.total_seconds()/3600; X.to_pickle(f'T3_{sys.argv[1]}.pkl')
X=X.sort_values('at'); f=X[X.e>.01].drop_duplicates(['gid','aid','mkt','side']); print('FIRST TIME IT QUALIFIES, like the live job'); 
for (m,s),g in f.groupby(['mkt','side']): rep(f'  {m} {s}',g)
P=f[((f.mkt.isin(['Rebounds','Assists','Blocks','Reb+Ast']))&(f.side=='under'))]
def onep(x): return x.sort_values(['gid','aid','at','e'],ascending=[1,1,1,0]).drop_duplicates(['gid','aid'])
o=onep(P); print('proven unders, first qualifying time, one per player'); 
for a,b in((.05,1),(.03,.05),(.01,.03),(.01,1),(.02,1),(.03,1)): rep(f'  edge {a}-{b}',o[(o.e>a)&(o.e<=b)])
print('by hours before tip'); 
for a,b in((12,99),(6,12),(3,6),(1,3),(0,1)): rep(f'  {a}-{b}h (first time)',o[(o.hb>a)&(o.hb<=b)]); rep(f'  {a}-{b}h (any snapshot)',onep(X[(X.hb>a)&(X.hb<=b)&(X.e>.01)&(X.side=='under')&X.mkt.isin(['Rebounds','Assists','Blocks','Reb+Ast'])]))
