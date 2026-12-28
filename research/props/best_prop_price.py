import sys; sys.path.insert(0,'/home/claude/hp')
from grade import *
LN=pd.read_pickle('/home/claude/hp/LN.pkl'); LN=LN[LN.mkt.isin(['Rebounds','Blocks'])]
N=pd.read_pickle('/home/claude/hp/N_prod.pkl')
SV,OP,CL=pd.read_pickle('/home/claude/bk/rerun.pkl')
C={'2023-24':['58','47','45','41','48'],'2025-26':['58','59']}
for w,sel in(('open','clean opener'),('close','clean close')):
    p=SV[sel]; p=p[(p.e>.01)&(p.s=='2023-24')][['gid','aid','mkt','line','u','act','p','s']]
    q=LN[(LN.s=='2023-24')&(LN.when==w)&LN.book.isin(C['2023-24'])].copy(); q['gid']=q.gid.astype(N.gid.dtype); q=q.drop_duplicates(['gid','aid','mkt','book'])
    m=p.merge(q[['gid','aid','mkt','book','line','u']].rename(columns={'line':'bl','u':'bu'}),on=['gid','aid','mkt']); m['n']=m.groupby(['gid','aid','mkt']).book.transform('size'); m=m[(m.n>=3)&m.bu.notna()]
    m['r']=np.where(m.act<m.bl,pay(m.bu.values),np.where(m.act>m.bl,-1.,0.)); m['imp']=imp(m.bu.values)
    b=m.sort_values(['bl','imp'],ascending=[False,True]).drop_duplicates(['gid','aid','mkt']); same=m[m.bl==m.line].sort_values('imp').drop_duplicates(['gid','aid','mkt'])
    f=lambda v:f'{(v>0).sum()}-{(v<0).sum()} {v.sum():+.1f}u {100*v.mean():+.1f}%'
    print(w,'picks',len(b),'one book',f(b.p),'| avg book %.1f%%'%(100*m.groupby(['gid','aid','mkt']).r.mean().mean()),'| best line then price',f(b.r),'| same line best price',f(same.r)); print('  another book had a higher line',(b.bl>b.line).mean().round(3),'same line better price',((b.bl==b.line)&(b.imp<imp(b.u.values)-.002)).mean().round(3),'typical price gain pts',round(100*(imp(same.u.values)-same.imp).mean(),2))
    hi=b[b.bl>b.line]; print('  when higher line elsewhere',len(hi),'at one book',f(hi.p),'best',f(hi.r)); 
    g=m.assign(better=(m.bl>m.line)|((m.bl==m.line)&(m.imp<imp(m.u.values)-.002)))
    print('  by book roi',{k:(len(x),round(100*x.r.mean(),1)) for k,x in m.groupby('book')})
