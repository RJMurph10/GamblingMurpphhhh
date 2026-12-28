import io,contextlib,collections
with contextlib.redirect_stdout(io.StringIO()): exec(open('final26.py').read().split("p=pred(T1,bt); Z=None")[0])
# 'lite' runs model: only what an ESPN box score gives (no whiffs, no ground balls), and a tiny one
LITE=[x for x in X2 if x not in('sg','ss')]; TINY=['ho','ow','sx','sk','sb','sh','px','pf','tc','wo','wi','wx','wwo','wwi','dome']
for n,X in(('lite',LITE),('tiny',TINY)):
    out=pd.Series(np.nan,index=g.index)
    for y in range(2020,2027):
        tr=S[S.y<y]; te=sides(g[g.season==y]); m=sm.GLM(tr.r,sm.add_constant(tr[X]),family=sm.families.Poisson()).fit(); out=out.fillna(m.predict(sm.add_constant(te[X],has_constant='add')).groupby(te.i).sum())
    g['m_'+n]=out
T0=prep('dk',range(2021,2026)); T1=prep('dk',[2026]); q=(4,4.5,45); ALL=pd.concat([T0,T1])
V={'full':lambda d:[d.mk0-d.ft,d.wxm,d.m_v3-d.ft],'lite':lambda d:[d.mk0-d.ft,d.wxm,d.m_lite-d.ft],'tiny':lambda d:[d.mk0-d.ft,d.wxm,d.m_tiny-d.ft],'mkt+wx':lambda d:[d.mk0-d.ft,d.wxm],'mkt+wx one gap':lambda d:[d.mk0+d.wxm-d.ft]}
def N(d,s):
    n=noisy(d,*q,s); e=d.copy(); e['wxm']=2*(n.values@B0)
    for c in('m_v3','m_lite','m_tiny'): e[c]=d[c]+(n.values-d[W].values)@B2
    return e
E=[N(ALL,s) for s in range(6)]
for nm,FF in V.items():
    F=FF
    for th in(.02,.03,.04):
        tot=collections.defaultdict(list); w=l=0
        for e in E:
            for y in range(2022,2027):
                tr_=e[e.season<y]; te_=e[e.season==y]; u,s,mk,o=grade(te_,pred(te_,fit(tr_)),th); tot[y].append((u.sum(),len(u))); w+=(u>0).sum(); l+=(u<0).sum()
        U={y:np.mean([a for a,_ in v]) for y,v in tot.items()}; n=sum(np.mean([b_ for _,b_ in v]) for v in tot.values()); print(f'{nm:15s} EV>{th} {w/6:.0f}-{l/6:.0f} {sum(U.values()):+.1f}u {100*sum(U.values())/n:+.1f}%',{y:round(v,1) for y,v in U.items()})
F=V['full']; print('weights all seasons full',fit(E[0]).round(4))
for k in V: F=V[k]; print(k,np.mean([fit(e) for e in E],0).round(4))
g.to_pickle('G4.pkl')
# run line at the opener, 2021-25
o=pd.read_csv('mlb-reference-data/odds_flat.csv',low_memory=False); r=o[(o.market=='pointspread')]; print(r[[c for c in r.columns if 'spread' in c or 'odds' in c or c in('sportsbook','date')]].dropna(axis=1,how='all').sample(4,random_state=2).to_string())
