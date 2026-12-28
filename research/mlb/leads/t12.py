import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): exec(open('t11.py').read().split("c=np.nanquantile(E2.pen[a],.25); D=")[0])
Dy=E2[E2.night==0]; med=lambda col,q=.5:np.nanquantile(E2[col][a],q)
print('DAY games, starter ER under. rows = bullpen cut, cols: all | total<=8 | total<=8.5 | total<=8 & <80F')
for q in(.25,.35,.5,.65,1.01):
    c=np.nanquantile(E2.pen[a],min(q,1)); B=Dy[(Dy.pen<=c)|(q>1)]; print(q,ln(B),'|',ln(B[B.tot<=8]),'|',ln(B[B.tot<=8.5]),'|',ln(B[(B.tot<=8)&(B.temp*10+72<80)]))
c=np.nanquantile(E2.pen[a],.5); W=Dy[Dy.pen>c]; print('worse half pens, day, total<=8',ln(W[W.tot<=8])); N=E2[(E2.night==1)&(E2.pen<=c)&(E2.tot<=8)]; print('night, better half, total<=8',ln(N))
for c0,n in((np.nanquantile(E2.pen[a],.25),'best 25%'),(c,'best 50%')):
    K=Dy[(Dy.pen<=c0)&(Dy.tot<=8)]; rng=np.random.default_rng(0); gg=K.groupby('gid').p.agg(['sum','size']).values; bs=[(lambda k:k[:,0].sum()/k[:,1].sum())(gg[rng.integers(0,len(gg),len(gg))]) for _ in range(5000)]; t=K.groupby('pl').p.sum().sort_values(ascending=False); print(n,'total<=8 day: 95%',np.percentile(bs,[2.5,97.5]).round(3),'w/o 5 best pitchers',round(100*K[~K.pl.isin(t.index[:5])].p.mean(),1),'by month',K.groupby('mon').p.sum().round(1).to_dict(),'by total',{k:(len(v),round(100*v.p.mean(),1)) for k,v in K.groupby('tot')})
hh=pd.read_pickle('hh.pkl'); H=hh[hh.line>=4]; print('\nwasteful, line 4.5+',ln(H)); 
for l,k in {'+ below-67pct K':H.p_k<np.nanquantile(X[(X.mkt=='Hits allowed')&(X.side=='under')&(X.s<2026)].p_k,.67),'+ road':H.home_==0,'+ total 8.5+':H.tot>=8.5}.items(): print(l,ln(H[k]),'| drop',ln(H[~k]))
