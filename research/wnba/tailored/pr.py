import re
s=open('/home/claude/gs/allbet.py').read(); a=open('all.py').read(); exec(a[:a.index("C={'Points'")])
D=pd.read_pickle('D.pkl'); D=D[D.mh.notna()]; b=pd.read_pickle('/home/claude/multi/wnba.pkl'); b['gid']=b.gid.astype(str); b['k']=b.pl.map(nm); b['s']=b.s.astype(int)
exec(s[s.index("def nbq"):s.index("for mk in sorted")]); WT=dict(Rebounds=(.05,.76,.40),Points=(0.03,.74,.24),Assists=(.03,.62,.38)); G0=(.04,.85,.33); Z=[]
AL={'Points':.05,'Rebounds':.05,'Assists':.1,'3-pointers':.1,'Pts+Reb':.03,'Pts+Ast':.03,'Pts+Reb+Ast':.03,'Reb+Ast':.05}
for mk in sorted(set(b.mkt)):
    if 'q_'+mk not in D: continue
    x=b[b.mkt==mk].drop_duplicates(['gid','k','side']); w=x.pivot(index=['gid','k'],columns='side',values=['pr','w','p']).dropna(); w.columns=[f'{i}_{j}' for i,j in w.columns]
    w=w.astype(float).reset_index().merge(x.drop_duplicates(['gid','k'])[['gid','k','pl','tm','s','line','act','ishome','lm','gapu','spr','tot']].rename(columns={'spr':'sp0'}),on=['gid','k']).merge(D[['gid','k','em','ms','mh','rest','outm','q_'+mk,'a_'+mk]],on=['gid','k'])
    w=w[(w.act!=w.line)&((w.act-w['a_'+mk]).abs()<.6)&w.pr_over.between(-180,160)&w.pr_under.between(-180,160)]
    po,pu=imp(w.pr_over),imp(w.pr_under); w['beu'],w['beo']=pu,po; w['mk']=pu/(po+pu); w['y']=(w.act<w.line)*1.; w['q']=nbq(w['q_'+mk],w.line,AL[mk],.8*w.ms/w.em); c0,c1,c2=WT.get(mk,G0); w['fu']=sig(c0+c1*lg(w.mk)+c2*lg(w.q)); w['e']=w.fu-pu; w['eo']=1-w.fu-po; w['mkt']=mk; w['proj']=w['q_'+mk]; Z.append(w.drop(columns=['q_'+mk,'a_'+mk]))
    t=fit(np.c_[lg(w.mk),lg(w.q)],w.y.values); print(f'== {mk} n{len(w)} over hit {100-w.y.mean()*100:.1f} | log loss market {ll(w.mk,w.y):.4f} NBA blend {ll(w.fu,w.y):.4f} | own weights {t.round(2)}')
    for e in(0,.02,.04): rep(f'  under edge>{e}',w[w.e>e],'under'); rep(f'  over  edge>{e}',w[w.eo>e],'over')
Z=pd.concat(Z); Z.to_pickle('Z.pkl'); print('\nALL unders'); 
for e in(0,.02,.04): rep(f'  under edge>{e}',Z[Z.e>e],'under'); rep(f'  over edge>{e}',Z[Z.eo>e],'over')
