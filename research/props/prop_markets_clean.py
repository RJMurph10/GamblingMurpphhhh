import sys; sys.path.insert(0,'hp')
from grade import *
A=pd.read_pickle('bk/LA.pkl'); BADC={('2022-23',b) for b in('40','45','48','52','57')}|{('2024-25','59')}
key=list(zip(A.s,A.book)); bad=pd.Series([k in BADC for k in key],index=A.index)
A=A[~((A.when=='close')&bad)]; A=A[~((A.mkt.isin(['Blocks']))&A.book.isin(['45','52','59'])&A.s.isin(['2022-23','2024-25']))]
PR={b:i for i,b in enumerate(['DK','58','47','41','59','45','40','48','52','57','1005'])}; A['r']=A.book.map(PR).fillna(50); A=A.sort_values('r')
D={w:A[A.when==w].drop_duplicates(['gid','aid','mkt']) for w in('open','close')}
pd.to_pickle(D,'bk/LC.pkl')
for f in('N_known','N_prod','F_known','T3_known'):
    x=pd.read_pickle(f'hp/{f}.pkl'); print(f,getattr(x,'shape',type(x)),[c for c in getattr(x,'columns',[]) if c.startswith(('n_','a_','p_'))])
N1=pd.read_pickle('hp/N_known.pkl')
def norm(N): N=N.copy(); N['gid']=N.gid.astype(str); N['aid']=N.aid.astype(float).astype(int); return N
for tag in('N_prod','N_known','F_known','T3_known'):
    try: N=norm(pd.read_pickle(f'hp/{tag}.pkl'))
    except Exception as e: print(tag,e); continue
    mks=[c[2:] for c in N.columns if c.startswith('n_')]
    if not mks or 'em' not in N: continue
    N=N.drop_duplicates(['gid','aid'])
    for c in('outm','posn','spr','mh','ms','k'): 
        if c not in N: N[c]=0 
    for mk in mks:
        if tag=='N_known' and mk in('Rebounds','Blocks'): continue
        for w in('open','close'):
            LN=D[w]
            if (LN.mkt==mk).sum()<1000 or 'a_'+mk not in N: continue
            try: x=walk(LN[['s','gid','aid','mkt','line','o','u']],N,[mk],('2023-24','2024-25','2025-26','2026-27'))
            except Exception as e: print(tag,mk,w,'ERR',e); continue
            for sd in('under','over'):
                q=x[(x.side==sd)&(x.e>.01)].merge(N[['gid','aid','l3']] if 'l3' in N else N[['gid','aid']].assign(l3=0),on=['gid','aid']); 
                rep(f'{tag} {mk} {sd} {w} 1+',q); 
                if len(q)>300: rep(f'   3+',q[q.e>.03]); 
                if sd=='under' and len(q)>300 and 'em' in q: rep('   without minutes down',q[q.l3-q.em>-4])
