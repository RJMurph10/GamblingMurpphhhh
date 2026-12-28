import sys; sys.path.insert(0,'/home/claude/hp')
from grade import *; from hoops import nm
CL=pd.read_pickle('/home/claude/hp/LN.pkl'); CL=CL[CL.mkt.isin(['Rebounds','Blocks'])]
C={'2022-23':['47','41','48'],'2023-24':['58','47','45','41','48'],'2024-25':['58'],'2025-26':['58','59'],'2026-27':['DK']}
CL=CL[CL.s.isin(C)&(CL.when=='close')]; CL['r']=[C[s].index(b) if b in C[s] else 99 for s,b in zip(CL.s,CL.book)]; CL=CL[CL.r<99].sort_values('r').drop_duplicates(['gid','aid','mkt'])
c=CL[CL.s=='2026-27']; print('hrs before tip',((pd.to_datetime(c.date)-pd.to_datetime(c['at'])).dt.total_seconds()/3600).describe().round(2).to_dict()); 
CL=CL[(CL.s!='2026-27')|(pd.to_datetime(CL['at'])<pd.to_datetime(CL.date))]
N=pd.read_pickle('/home/claude/hp/N_prod.pkl'); CL['gid']=CL.gid.astype(N.gid.dtype)
x=walk(CL,N,['Rebounds','Blocks'],('2026-27',)); u=x[x.side=='under']; f=lambda q:((q.p>0).sum(),(q.p<0).sum(),round(q.p.sum(),1))
print('strong',f(u[u.e>.03]),'1-3',f(u[(u.e>.01)&(u.e<=.03)]))
E_={(g,a):e for g,a,e in zip(u[u.mkt=='Rebounds'].gid,u[u.mkt=='Rebounds'].aid,u[u.mkt=='Rebounds'].e)}
R=pd.read_pickle('/home/claude/roi/REB.pkl'); R=R[R.s=='2026-27'].copy(); R['gid']=R.gid.astype(N.gid.dtype); R=R.merge(N[['gid','aid','k']].drop_duplicates(['gid','k']),on=['gid','k'])[['gid','aid','rproj','act']].merge(CL[CL.mkt=='Rebounds'][['gid','aid','line','u']],on=['gid','aid'])
R['gap']=(R.line-R.rproj)/R.line.clip(lower=1); R=R[(R.gap>=.1)&R.u.between(-160,400)]; R=R[[E_.get((a,b),0)>=0 for a,b in zip(R.gid,R.aid)]]; R['p']=np.where(R.act<R.line,pay(R.u.values),np.where(R.act>R.line,-1,0)); s=R.line.isin([4.5,5.5])|(R.gap>=.3); print('reb strong',f(R[s]),'other',f(R[~s]))
b=pd.read_pickle('/home/claude/multi/nba.pkl'); b=b[(b.mkt=='Blocks')&(b.rest<=1)&(b.s=='2026-27')].drop_duplicates(['gid','pl']); b=b.assign(k=b.pl.map(nm),gid=b.gid.astype(str).astype(N.gid.dtype))[['gid','k','act']].merge(N[['gid','aid','k']].drop_duplicates(['gid','k']),on=['gid','k']).merge(CL[CL.mkt=='Blocks'][['gid','aid','line','u']],on=['gid','aid']); b=b[((b.line>=1.5)|(b.u>=100))&b.u.between(-160,150)]; b['p']=np.where(b.act<b.line,pay(b.u.values),-1.); print('b2b',f(b))
print('--- this season, as graded on the site (opening line) vs last line, same bets')
R0=pd.read_pickle('/home/claude/roi/REB.pkl'); R0=R0[(R0.s=='2026-27')&(R0.agree!='against')].copy(); R0['gid']=R0.gid.astype(N.gid.dtype)
R0['pp']=np.where(R0.act<R0.line,pay(R0.u.values),np.where(R0.act>R0.line,-1,0)); st=lambda l,p:l.isin([4.5,5.5])|((l-p)/l.clip(lower=1)>=.3)
j=R0.merge(N[['gid','aid','k']].drop_duplicates(['gid','k']),on=['gid','k']).merge(CL[CL.mkt=='Rebounds'][['gid','aid','line','u']].rename(columns={'line':'cl','u':'cu'}),on=['gid','aid'])
j['cp']=np.where(j.act<j.cl,pay(j.cu.values),np.where(j.act>j.cl,-1,0)); s=st(j.line,j.rproj)
g=lambda v:((v>0).sum(),(v<0).sum(),round(v.sum(),1))
print('all filed',g(R0.pp),'| with a last line',len(j),g(j.pp),'->',g(j.cp)); print('strong',g(j.pp[s]),'->',g(j.cp[s]),'other',g(j.pp[~s]),'->',g(j.cp[~s]))
