s=open('all.py').read(); exec(s[:s.index("C={'Points'")])
D=pd.read_pickle('D.pkl'); D=D[D.mh.notna()]; b=pd.read_pickle('/home/claude/multi/nba.pkl'); b['gid']=b.gid.astype(str); b['k']=b.pl.map(nm); up=json.load(open('/tmp/up-nba.json')); T=[]; Zs=[]
S=['2023-24','2024-25','2025-26','2026-27']; info={}
def nbq(mu,line,al,cv): mu=np.maximum(mu,.05); v=mu+al*mu**2+.5*(mu*cv)**2+1e-6; r=mu**2/(v-mu); return nbinom.cdf(np.floor(line),r,r/(r+mu)).clip(.005,.995)
for mk in sorted(set(b.mkt)):
    if 'q_'+mk not in D: continue
    x=b[b.mkt==mk].drop_duplicates(['gid','k','side']); w=x.pivot(index=['gid','k'],columns='side',values=['pr','w','p']).dropna(); w.columns=[f'{a}_{c}' for a,c in w.columns]
    w=w.astype(float).reset_index().merge(x.drop_duplicates(['gid','k'])[['gid','k','s','line','act','rest','lm','ishome','gapu']],on=['gid','k']).merge(D[['gid','k','em','ms','mh','rest','q_'+mk,'a_'+mk]].rename(columns={'rest':'rd'}),on=['gid','k'])
    po,pu=imp(w.pr_over),imp(w.pr_under); w['beu'],w['beo']=pu,po; w['mk']=pu/(po+pu); w['y']=(w.act<w.line)*1.; w=w[(w.act!=w.line)&((w.act-w['a_'+mk]).abs()<.6)]; w['cv']=.8*w.ms/w.em
    # spread of outcomes picked on earlier seasons only
    w['fu']=np.nan; w['q']=np.nan
    for i,se in enumerate(S[1:],1):
        tr=w[w.s.isin(S[:i])]
        if len(tr)<800 or not (w.s==se).any(): continue
        al=min((0,.02,.05,.1,.15,.2,.3),key=lambda a:ll(nbq(tr['q_'+mk],tr.line,a,tr.cv),tr.y)); q=nbq(w['q_'+mk],w.line,al,w.cv); t=fit(np.c_[lg(tr.mk),lg(q[tr.index.map(w.index.get_loc)])],tr.y.values); te=(w.s==se).values
        w.loc[te,'q']=q[te]; w.loc[te,'fu']=sig(np.c_[np.ones(te.sum()),lg(w.mk[te]),lg(q[te])]@t)
    z=w[w.fu.notna()].assign(mkt=mk); Zs.append(z)
    if len(z)<100: continue
    al=min((0,.02,.05,.1,.15,.2,.3),key=lambda a:ll(nbq(w['q_'+mk],w.line,a,w.cv),w.y)); t=fit(np.c_[lg(w.mk),lg(nbq(w['q_'+mk],w.line,al,w.cv))],w.y.values); info[mk]=(al,t)
    print(f'== {mk}: model weight {t[2]:.2f} market {t[1]:.2f} | log loss market {ll(z.mk,z.y):.4f} blend {ll(z.fu,z.y):.4f}')
    for e in(.02,.04): rep(f'  under edge>{e}',z[z.fu-z.beu>e],'under')
    rep('  over  edge>0.02',z[1-z.fu-z.beo>.02],'over')
Z=pd.concat(Zs); Z['e']=Z.fu-Z.beu; Z['eo']=1-Z.fu-Z.beo; Z.to_pickle('Z.pkl')
print('\n== TRACKED EDGES with model')
B=(Z.mkt=='Blocks')&(Z.line>=1.5)&(Z.rest<=1); A=(Z.mkt=='Reb+Ast')&(Z.lm>=1)&(Z.ishome==False)
for l,m in(('b2b blocks 1.5+ under',B),('reb+ast line up road under',A)): rep(l,Z[m],'under'); rep('  model agrees (edge>0)',Z[m&(Z.e>0)],'under'); rep('  model disagrees',Z[m&(Z.e<=0)],'under')
print('\n== HIGH HIT RATE: chance of winning by our number, all markets')
for lo,hi in((.6,.65),(.65,.7),(.7,.75),(.75,.99)):
    for sd,pr,e in(('under',Z.fu,Z.e),('over',1-Z.fu,Z.eo)):
        q=(pr>=lo)&(pr<hi); rep(f'{sd} our chance {lo}-{hi} any',Z[q],sd); rep(f'{sd}   edge>0',Z[q&(e>0)],sd); rep(f'{sd}   edge>.02',Z[q&(e>.02)],sd)
print('\n== TONIGHT')
for g in up:
    for r in g['props']:
        pl,tm,mk,line,o,u,op=r[:7]
        if mk not in info or o is None or u is None: continue
        d=D[(D.gid==str(g['id']))&(D.k==nm(pl))]
        if d.empty: continue
        d=d.iloc[0]; al,t=info[mk]; po,pu=float(imp(np.array(o))),float(imp(np.array(u))); q=float(nbq(d['q_'+mk],line,al,.8*d.ms/d.em)); m=pu/(po+pu); f=float(sig(np.array([1,lg(m),lg(q)])@t)); T.append((g['name'],pl,mk,line,o,u,op,round(d['q_'+mk],1),round(d.mh,1),round(f,3),round(f-pu,3),round(1-f-po,3)))
T=pd.DataFrame(T,columns='game player mkt line over under open proj min pUnder edgeU edgeO'.split()); T['best']=T[['edgeU','edgeO']].max(axis=1)
for g,x in T.groupby('game'): print(g); print(x.sort_values('best',ascending=False).head(22).drop(columns=['game','best']).to_string(index=False))
