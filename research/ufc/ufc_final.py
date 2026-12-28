import contextlib,io
src=open('/home/claude/rs/ufc_bet.py').read()
with contextlib.redirect_stdout(io.StringIO()): exec(src)
Z['gap']=Z.age2-Z.age; big=Z.wc.str.contains('Heavy'); mid=Z.wc.str.contains('Middle|Welter'); lt=~big&~mid
rng=np.random.default_rng(2); ci=lambda u:'[%.1f, %.1f]'%tuple(100*np.percentile([rng.choice(u,len(u)).mean() for _ in range(4000)],[2.5,97.5]))
for n_,v in(('no heavy/LH',~big),('155 and under',lt)):
    for g in(5,6,7,8,9,10): q=Z[c&v&(Z.gap>=g)]; show(q,f'{n_} {g}+'); print('   95%',ci(q.u.values),'2010-20 %+.1f%%'%(100*q.u[q.yr<=2020].mean()),'2021-26 %+.1f%%'%(100*q.u[q.yr>2020].mean()))
    q=Z[Z.op.notna()&v&(Z.gap>=8)].copy(); q2=q.copy(); q['u']=q.uo; show(q,n_+' 8+ OPENER'); print('   95%',ci(q.u.values))
# same rule at ESPN's own book prices only (median of books), 2019+
f['eAx'],f['eBx']=f.eA,f.eB
E=pd.concat([pd.Series(f.eA.values,index=f.index),pd.Series(f.eB.values,index=f.index)]); E=E[f.yr.reindex(E.index)>=2010]
Z['e']=E.values; q=Z[Z.e.notna()&(Z.gap>=8)&lt].copy(); q['u']=np.where(q.w==1,q.e-1,-1); show(q,'155- 8+ at US book prices'); print('   95%',ci(q.u.values))
q=Z[Z.e.notna()&(Z.gap>=8)&~big].copy(); q['u']=np.where(q.w==1,q.e-1,-1); show(q,'no heavy 8+ at US book prices')
# older side, control
show(Z[c&(Z.gap<=-8)&lt],'bet the OLDER 155-')
