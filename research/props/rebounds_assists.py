import sys; sys.path.insert(0,'hp')
from grade import *
A=pd.read_pickle('bk/LA.pkl'); A=A[A.mkt=='Reb+Ast']; print(A.groupby(['s','book','when']).agg(n=('line','size'),u=('u','count'),mae=('act',lambda x:0)).to_string())
A['ae']=(A.act-A.line).abs(); print(A.groupby(['s','book','when']).ae.mean().round(2).to_dict())
N=pd.read_pickle('hp/N_known.pkl'); N['gid']=N.gid.astype(str); N['aid']=N.aid.astype(float).astype(int); N=N.drop_duplicates(['gid','aid'])
D={w:A[(A.when==w)&~((A.when=='close')&(A.book=='59')&(A.s=='2024-25'))].sort_values('book').drop_duplicates(['gid','aid']) for w in('open','close')}
T={w:table(d[['s','gid','aid','mkt','line','o','u']],N,'Reb+Ast') for w,d in D.items()}
PV=pd.read_pickle('hp/LS.pkl')
# weights: other season's openers (cross fit), and the rebound blend as a second opinion
for w in('open','close'):
    for s_ in T[w].s.unique():
        te=T[w][T[w].s==s_]; tr=T['open'][T['open'].s!=s_]
        W={'rebound blend':(.2,np.array([0.,.79,.33]))}
        if len(tr)>800: W['other season']=weights(tr)
        for nn,(al,t) in W.items():
            f=chance(te,al,t); q=te.assign(e=f-te.beu,p=np.where(te.y==1,pay(te.u.values),-1.),win=te.y,be=te.beu).merge(N[['gid','aid','l3']],on=['gid','aid']); q=q[q.l3-q.em>-4]
            rep(f'{w} {s_} {nn} 1+',q[q.e>.01]); rep('    3+',q[q.e>.03]); 
        rep(f'{w} {s_} every under',te.assign(p=np.where(te.y==1,pay(te.u.values),-1.),win=te.y,be=te.beu))
# overlap with rebound picks
O=pd.read_pickle('bk/rebW.pkl')[1]; r={(str(g),int(a)) for g,a,e in zip(O.gid,O.aid,O.e) if e>.01}
te=T['open']; 
for s_ in te.s.unique():
    al,t=.2,np.array([0.,.79,.33]); q=te[te.s==s_]; q=q.assign(e=chance(q,al,t)-q.beu,p=np.where(q.y==1,pay(q.u.values),-1.),win=q.y,be=q.beu); q=q[q.e>.01]; h=np.array([(g,a) in r for g,a in zip(q.gid,q.aid)]); rep(f'{s_} also a rebound pick',q[h]); rep(f'{s_} new',q[~h])
al,t=.2,np.array([0.,.79,.33])
for w in T:
    q=T[w]; q=q.assign(e=chance(q,al,t)-q.beu,p=np.where(q.y==1,pay(q.u.values),-1.),win=q.y).merge(N[['gid','aid','l3']],on=['gid','aid']); q=q[(q.l3-q.em>-4)&(q.e>.01)]; print('TOTAL',w,int(q.win.sum()),int(len(q)-q.win.sum()),round(q.p.sum(),1),round(100*q.p.mean(),1))
