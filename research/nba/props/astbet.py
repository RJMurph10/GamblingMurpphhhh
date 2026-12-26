s=open("allbet.py").read(); exec(s[:s.index("info={}")]); s=open("allbet.py").read(); exec([l for l in s.split("\n") if l.startswith("def nbq")][0])
D=pd.read_pickle('DA.pkl'); D['gid']=D.gid.astype(str); D['k']=D.pl.map(nm); D=D[D.n_Assists.notna()&D.n_Points.notna()]
D['n_Pts+Ast']=D.n_Points+D.n_Assists; D['n_Reb+Ast']=D.q_Rebounds+D.n_Assists; D['n_Pts+Reb+Ast']=D.n_Points+D.q_Rebounds+D.n_Assists; S=['2023-24','2024-25','2025-26','2026-27']; Zs=[]
b=b.drop(columns=[c for c in('mh',) if c in b])
for mk in['Assists','Pts+Ast','Reb+Ast','Pts+Reb+Ast']:
    x=b[b.mkt==mk].drop_duplicates(['gid','k','side']); w=x.pivot(index=['gid','k'],columns='side',values=['pr','w','p']).dropna(); w.columns=[f'{a}_{c}' for a,c in w.columns]
    w=w.astype(float).reset_index().merge(x.drop_duplicates(['gid','k'])[['gid','k','s','date','line','act','lm','ishome','rest','spr']].rename(columns={'spr':'sp0','rest':'rs'}),on=['gid','k']).merge(D[['gid','k','em','ms','mh','n_'+mk,'q_'+mk,'a_'+mk,'outm','outa','gone','topout','back','mluck','arena','p3','oAr','oFM','h3','hl','shL','stp','stt','posn','r_Assists']],on=['gid','k'])
    po,pu=imp(w.pr_over),imp(w.pr_under); w['beu'],w['beo']=pu,po; w['mk']=pu/(po+pu); w['y']=(w.act<w.line)*1.; w=w[(w.act!=w.line)&((w.act-w['a_'+mk]).abs()<.6)&w.pr_over.between(-180,160)&w.pr_under.between(-180,160)].reset_index(drop=True); w['cv']=.8*w.ms/w.em
    for v in'nq':
        w['f_'+v]=np.nan
        for i,se in enumerate(S[1:],1):
            tr=w[w.s.isin(S[:i])]; te=(w.s==se).values
            if len(tr)<800 or not te.any(): continue
            al=min((0,.02,.05,.1,.15,.2,.3),key=lambda a:ll(nbq(tr[v+'_'+mk],tr.line,a,tr.cv),tr.y)); f=lambda z:np.c_[lg(z.mk),lg(nbq(z[v+'_'+mk],z.line,al,z.cv))]; t=fit(f(tr),tr.y.values); w.loc[te,'f_'+v]=sig(np.c_[np.ones(te.sum()),f(w[te])]@t)
        if v=='n': tt=t
    w['mkt']=mk; w['proj']=w['n_'+mk]; Zs.append(w.drop(columns=[c for c in('n_'+mk,'q_'+mk,'a_'+mk)])); z=w[w.f_n.notna()]
    print(f'== {mk} n{len(z)} weights {tt.round(2)} log loss market {ll(z.mk,z.y):.4f} old {ll(z.f_q,z.y):.4f} new {ll(z.f_n,z.y):.4f}')
    for v,l in(('q','old'),('n','NEW')):
        for e in(.01,.02,.03,.05): rep(f'  {l} under {e}',z[z['f_'+v]-z.beu>e],'under'); rep(f'  {l} over {e}',z[1-z['f_'+v]-z.beo>e],'over')
Z=pd.concat(Zs); Z.to_pickle('ZA.pkl')
Z=Z[Z.f_n.notna()].copy(); Z['eu']=Z.f_n-Z.beu; Z['eo']=1-Z.f_n-Z.beo
A=pd.concat([Z.assign(side='under',e=Z.eu,p=Z.p_under,w=Z.w_under,be=Z.beu,pr=Z.pr_under),Z.assign(side='over',e=Z.eo,p=Z.p_over,w=Z.w_over,be=Z.beo,pr=Z.pr_over)])
q=open('scochk.py').read(); exec(q[q.index("def r(l,q)"):q.index("print('SCORING PROPS")])
a=A[A.mkt=='Assists']; print('\nASSISTS ONLY tiers')
for sd in('under','over','both'):
    y=a if sd=='both' else a[a.side==sd]
    for lo,hi in((.01,.03),(.03,.05),(.05,1),(.01,1),(.02,1)): r(f' {sd} edge {lo}-{hi}',y[(y.e>lo)&(y.e<=hi)])
B=a[a.e>.02]; print('\nASSISTS 2%+ checks')
for sd in('under','over'):
    y=B[B.side==sd]
    for l,m in(('line 0.5-2.5',y.line<3),('line 3.5-5.5',y.line.between(3,6)),('line 6.5+',y.line>6),('starter',y.stt==1),('bench',y.stt==0),('nobody missing',y.outm==0),('regulars missing',y.outm>0),('top target out',y.topout==1),('30%+ of his assists go to men out',y.gone>.3),('ball handler back',y.back>=4),('teammates shot hot lately',y.mluck>1),('teammates shot cold lately',y.mluck<-1),('favored 8+',y.sp0>=8),('dog 8+',y.sp0<=-8),('plus price',y.pr>=100),('juiced -130 or worse',y.pr<=-130),('line moved up 1+',y.lm>=1),('big man',y.posn<=1),('guard',y.posn>=3),('home',y.ishome==True),('road',y.ishome==False)): r(f' {sd} {l}',y[m])
print('\nNO MODEL angles, all assist props')
z=Z[Z.mkt=='Assists']
for l,m in(('top target out',z.topout==1),('30%+ links gone',z.gone>.3),('ball handler back',z.back>=5),('mates hot (top 10%)',z.mluck.rank(pct=True)>.9),('mates cold',z.mluck.rank(pct=True)<.1),('last 3 way over norm',z.h3>1.4*z.r_Assists*z.mh),('generous arena',z.arena.rank(pct=True)>.9),('stingy arena',z.arena.rank(pct=True)<.1)): rep(' under '+l,z[m],'under'); rep(' over  '+l,z[m],'over')
