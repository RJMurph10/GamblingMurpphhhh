import sys; sys.path.insert(0,'/home/claude/hp')
from grade import *; import re,unicodedata
CLEAN={'2022-23':['47','41','48'],'2023-24':['58','47','45','41','48'],'2024-25':['58'],'2025-26':['58','59']}
LN=pd.read_pickle('/home/claude/hp/LN.pkl'); LN=LN[LN.mkt.isin(['Rebounds','Blocks'])&(LN.s!='2026-27')&(LN.s!='2021-22')]
LN['r']=[CLEAN[s].index(b) if b in CLEAN[s] else 99 for s,b in zip(LN.s,LN.book)]; LN=LN[LN.r<99].sort_values('r')
OP=LN[LN.when=='open'].drop_duplicates(['gid','aid','mkt']); CL=LN[LN.when=='close'].drop_duplicates(['gid','aid','mkt'])
N=pd.read_pickle('/home/claude/hp/N_prod.pkl'); LS=pd.read_pickle('/home/claude/hp/LS.pkl'); OLD=LS[LS.mkt.isin(['Rebounds','Blocks'])&(LS.s!='2026-27')]
for d in(OP,CL,OLD): d['gid']=d.gid.astype(str) if False else d.gid
try: OP['gid']=OP.gid.astype(N.gid.dtype); CL['gid']=CL.gid.astype(N.gid.dtype); OLD=OLD.assign(gid=OLD.gid.astype(N.gid.dtype))
except Exception as e: print(e)
T=('2023-24','2024-25','2025-26'); SV={}
for nmz,D in(('as filed',OLD),('clean opener',OP),('clean close',CL)):
    x=walk(D,N,['Rebounds','Blocks'],T); u=x[x.side=='under']; SV[nmz]=u; print('==',nmz)
    for m in('Rebounds','Blocks'):
        q=u[u.mkt==m]; [rep(f'{m} {a}-{b}',q[(q.e>a)&(q.e<=b)]) for a,b in((.03,1),(.01,.03),(.01,1))]
    [rep(f'both {a}-{b}',u[(u.e>a)&(u.e<=b)]) for a,b in((.03,1),(.01,.03),(.01,1))]
    rep('every under',u)
# picked at the clean opener, graded at the clean close
o=SV['clean opener']; o=o[o.e>.01]; j=o.merge(CL[['gid','aid','mkt','line','o','u']].rename(columns={'line':'cl','o':'co','u':'cu'}),on=['gid','aid','mkt']); j['p0']=j.p; j['p']=np.where(j.act<j.cl,pay(j.cu.values),np.where(j.act>j.cl,-1,0)); j['be']=imp(j.cu.values)
for a,b in((.03,1),(.01,.03)): q=j[(j.e>a)&(j.e<=b)]; rep(f'opener picks {a}-{b} at the close',q)
pd.to_pickle((SV,OP,CL),'/home/claude/bk/rerun.pkl')
# star rebound rule
R=pd.read_pickle('/home/claude/roi/REB.pkl'); print('rule: gap min',R.gap.min(),'price',R.u.min(),R.u.max(),'line',R.line.min(),R.line.max()); print(R.groupby('s').size())
ids=N[['gid','aid','k']].drop_duplicates(['gid','k']); R['gid']=R.gid.astype(N.gid.dtype); R=R[R.s!='2026-27'].merge(ids,on=['gid','k'],how='left'); print('no id',R.aid.isna().mean())
for nmz,D in(('opener',OP),('close',CL)):
    w=R[(R.agree!='against')].merge(D[D.mkt=='Rebounds'][['gid','aid','line','o','u']].rename(columns={'line':'l2','o':'o2','u':'u2'}),on=['gid','aid'])
    w['g2']=(w.l2-w.rproj)/w.l2.clip(lower=1); w['p']=np.where(w.act<w.l2,pay(w.u2.values),np.where(w.act>w.l2,-1,0)); w['be']=imp(w.u2.values); w['win']=(w.act<w.l2)*1.; w['str']=w.l2.isin([4.5,5.5])|(w.g2>=.3)
    ok=(w.g2>=R.gap.min()-1e-9)&w.u2.between(R.u.min(),R.u.max())
    print('== star rebounds, clean',nmz); rep('all that had a line',w); rep('still qualifies',w[ok]); rep('  strong',w[ok&w.str]); rep('  other',w[ok&~w.str])
# back to back blocks
b=pd.read_pickle('/home/claude/multi/nba.pkl'); q=b[(b.mkt=='Blocks')&(b.rest<=1)&b.p.notna()&(b.s!='2026-27')].drop_duplicates(['gid','pl']); from hoops import nm
q=q.assign(k=q.pl.map(nm),gid=q.gid.astype(str).astype(N.gid.dtype)).merge(ids,on=['gid','k'])
for nmz,D in(('opener',OP),('close',CL)):
    w=q[['s','gid','aid','act']].merge(D[D.mkt=='Blocks'][['gid','aid','line','u']],on=['gid','aid']); w['p']=np.where(w.act<w.line,pay(w.u.values),-1); w['be']=imp(w.u.values); w['win']=(w.act<w.line)*1.
    rep('b2b blocks '+nmz,w[((w.line>=1.5)|(w.u>=100))&w.u.between(-160,150)])
