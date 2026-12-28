src=open('/home/claude/bk/rebcut.py').read().split("rep('current close'")[0]; exec(src)
for nmz,X in(('CLOSE',W),('OPEN',O)):
    print('##',nmz); low=X.mt<=-4; keep=X[~low]
    rep('current',X); rep('dropped: minutes down 4+',X[low]); rep('  strong',X[low&X.strong]); rep('  model edge 1+',X[low&(X.e>.01)])
    for c in(-6,-5,-3,-2): rep(f'  mt<={c}',X[X.mt<=c])
    rep('kept',keep)
    B=keep.strong&(keep.e>.01); rep('BOTH strong+model 1+ (all)',X[X.strong&(X.e>.01)]); rep('BOTH after cut',keep[B]); rep('BOTH edge 3+ after cut',keep[B&(keep.e>.03)])
    rep('model only after cut',keep[(keep.e>.01)&~keep.strong]); rep('model only 1-3',keep[(keep.e>.01)&(keep.e<=.03)&~keep.strong]); rep('model only 3+',keep[(keep.e>.03)&~keep.strong]); rep('strong only (0-1) after cut',keep[keep.strong&(keep.e<=.01)])
    m=keep[(keep.e>.01)&~keep.strong]; rep('model only, line<=2.5',m[m.line<=2.5]); rep('model only, line>2.5',m[m.line>2.5]); rep('model only other-rule',m[m.rule]); rep('model only no-rule',m[~m.rule]); rep('all line 2.5-',keep[keep.line<=2.5]); rep('both line 2.5-',keep[B&(keep.line<=2.5)]) 
    for nm_,q in(('BOTH after cut',keep[B]),('kept',keep)):
        g=q.p.groupby(q.gid).agg(['sum','size']).values; rng=np.random.default_rng(1); bs=[(lambda z:z[:,0].sum()/z[:,1].sum())(g[rng.integers(0,len(g),len(g))]) for _ in range(3000)]; print('   ',nm_,'95%',np.percentile(bs,[2.5,97.5]).round(3), f'{int(q.win.sum())}-{int(len(q)-q.win.sum())}')
# blind check: does the minutes signal hold in ALL unders regardless of picks?
A=pd.read_pickle('/home/claude/bk/rebW.pkl')
for nmz,X in zip(('close','open'),A):
    X['mt']=X.l3-X.em
    for a,b in((-40,-4),(-4,4),(4,40)): rep(f'all unders {nmz} mt {a}..{b}',X[(X.mt>a)&(X.mt<=b)])
src=open('/tmp/rc2.py').read().split("for nmz,X in(('CLOSE'")[0]; exec(src)
W=W[W.mt>-4]; f=lambda l,q:(rep(l,q),print('     ',int(q.win.sum()),int(len(q)-q.win.sum()),round(q.p.sum(),1)))
f('model 3+',W[W.e>.03]); f('model 1-3',W[(W.e>.01)&(W.e<=.03)]); f('strong rule',W[W.strong]); f('both',W[W.strong&(W.e>.01)])
# blocks, same minutes test, last line
s=open('/tmp/s27.py').read().split("x=walk(")[0]; exec(s)
B=CL[CL.mkt=='Blocks']; w=table(B,N,'Blocks').merge(N[['gid','aid','l3']].drop_duplicates(['gid','aid']),on=['gid','aid']); w['mt']=w.l3-w.em; w['p']=np.where(w.y==1,pay(w.u.values),-1.); w['win']=w.y; w['be']=w.beu
for a,b in((-40,-4),(-4,40)): rep(f'all block unders mt {a}..{b}',w[(w.mt>a)&(w.mt<=b)])
x=walk(B,N,['Blocks'],('2023-24','2024-25','2025-26','2026-27')); x=x[(x.side=='under')&(x.e>.01)].merge(w[['gid','aid','mt']],on=['gid','aid'])
for a,b in((-40,-4),(-4,40)):
    for c,d in((.03,1),(.01,.03)): f(f'block picks e{c} mt {a}..{b}',x[(x.mt>a)&(x.mt<=b)&(x.e>c)&(x.e<=d)])
g=lambda q:(int(q.win.sum()),int(len(q)-q.win.sum()),round(q.p.sum(),1))
k=x[(x.mt>-4)&(x.s=='2026-27')]; r=W[W.s=='2026-27']
print('THIS SEASON 3+',g(r[r.e>.03]),g(k[k.e>.03]),'1-3',g(r[(r.e>.01)&(r.e<=.03)]),g(k[k.e<=.03]),'reb strong',g(r[r.strong]))
