from grade import *; from hoops import nm
b=site(); b['k']=b.pl.map(nm); N={m:pd.read_pickle(f'N_{m}.pkl') for m in('actual','known','rep_open','rep_close')}
ids=N['actual'][['gid','aid','k']]; LS=b[['s','gid','k','mkt','line','o','u']].merge(ids,on=['gid','k']).drop(columns='k'); LS.to_pickle('LS.pkl')
LN=pd.read_pickle('LN.pkl'); L27=LN[(LN.s=='2026-27')&(LN.gid.isin(set(N['rep_open'].gid)))]
A=walk(LS,N['actual'],CARD); tiers('A) opening lines, knowing who played (what I reported)',A)
K=walk(LS,N['known'],CARD); tiers('B) opening lines, only what was known the night before',K)
C=walk(LS,N['known'],CARD,('2026-27',),N['rep_open'],L27[L27.when=='open']); tiers('C) this season, opening line + injury report at that time (Nov 6 on)',C)
same=walk(LS,N['actual'],CARD,('2026-27',),N['actual'][N['actual'].gid.isin(set(L27.gid))],L27[L27.when=='open']); tiers('   same games with hindsight',same)
D=walk(LS,N['actual'],CARD,('2026-27',),N['rep_close'],L27[L27.when=='close']); tiers('D) this season, last line before tip + injury report then',D)
P=LN[(LN.book=='58')|(LN.s=='2026-27')]; Q=LN[LN.s.isin(['2022-23','2023-24'])&(LN.when=='close')].drop_duplicates(['gid','aid','mkt'])
W=pd.concat([Q,LN[(LN.book=='58')&LN.s.isin(['2024-25','2025-26'])&(LN.when=='close')],L27[L27.when=='close']]); E=walk(W,N['actual'],CARD); tiers('E) closing lines, all seasons, knowing who played',E)
pd.to_pickle(dict(A=A,K=K,C=C,D=D,E=E),'T1.pkl')
print('\nB by market 3%+'); o=one(K,.03); [rep(f'  {m} {s}',g) for (m,s),g in o.groupby(['mkt','side'])]
print('\nB in the C games, site lines'); tiers('  known-only features, same lines as C',walk(LS,N['known'],CARD,('2026-27',),N['known'][N['known'].gid.isin(set(L27.gid))],L27[L27.when=='open']))
print('B by side'); [rep('  '+s,g) for s,g in one(K).groupby('side')]
print('B 1%+ by market'); [rep(f'  {m} {s}',g) for (m,s),g in one(K,.01).groupby(['mkt','side'])]
