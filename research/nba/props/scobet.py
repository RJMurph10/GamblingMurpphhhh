s=open('allbet.py').read(); exec(s[:s.index("info={}")]); s=open('allbet.py').read(); 
import re as _r
i=s.index("def nbq"); exec(s[i:s.index("for mk in sorted")] if "for mk in sorted" in s[i:] else s[i:i+400].split("\n")[0])
D=pd.read_pickle('DS.pkl'); D['k']=D.pl.map(nm); D=D[D['n_Points'].notna()]; D['n_Rebounds'],D['n_Assists']=D.q_Rebounds,D.q_Assists
D['n_Pts+Reb']=D.n_Points+D.q_Rebounds; D['n_Pts+Ast']=D.n_Points+D.q_Assists; D['n_Pts+Reb+Ast']=D.n_Points+D.q_Rebounds+D.q_Assists; S=['2023-24','2024-25','2025-26','2026-27']; Zs=[]
MK=['Points','3-pointers','Pts+Reb','Pts+Ast','Pts+Reb+Ast']
for mk in MK:
    x=b[b.mkt==mk].drop_duplicates(['gid','k','side']); w=x.pivot(index=['gid','k'],columns='side',values=['pr','w','p']).dropna(); w.columns=[f'{a}_{c}' for a,c in w.columns]
    w=w.astype(float).reset_index().merge(x.drop_duplicates(['gid','k'])[['gid','k','s','line','act','lm','ishome','rest','tot','spr']].rename(columns={'spr':'sp0','tot':'t0','rest':'rs','ishome':'ih'}),on=['gid','k']).merge(D[['gid','k','em','ms','mh','n_'+mk,'q_'+mk,'a_'+mk,'luck','luck3','a3','a2','f3','r3pct','p3g','lastp','psd','asd','o3a','o3m','ofa','imp','outm','outp','posn','st','a3g','ra2','ra3','aid']],on=['gid','k'])
    po,pu=imp(w.pr_over),imp(w.pr_under); w['beu'],w['beo']=pu,po; w['mk']=pu/(po+pu); w['y']=(w.act<w.line)*1.; w=w[(w.act!=w.line)&((w.act-w['a_'+mk]).abs()<.6)&w.pr_over.between(-180,160)&w.pr_under.between(-180,160)].reset_index(drop=True); w['cv']=.8*w.ms/w.em
    for v in('n','q'):
        w['f_'+v]=np.nan
        for i,se in enumerate(S[1:],1):
            tr=w[w.s.isin(S[:i])]; te=(w.s==se).values
            if len(tr)<800: 
                if v=='n' or True:
                    if not te.any(): continue
                    if mk in('Pts+Reb','Pts+Ast','Pts+Reb+Ast') and len(tr)<800: continue
            al=min((0,.02,.05,.1,.15,.2,.3),key=lambda a:ll(nbq(tr[v+'_'+mk],tr.line,a,tr.cv),tr.y)); f=lambda z:np.c_[lg(z.mk),lg(nbq(z[v+'_'+mk],z.line,al,z.cv))]; t=fit(f(tr),tr.y.values)
            if te.any(): w.loc[te,'f_'+v]=sig(np.c_[np.ones(te.sum()),f(w[te])]@t); 
        if v=='n': tt=t
    w['mkt']=mk; w['proj']=w['n_'+mk]; Zs.append(w.drop(columns=['n_'+mk,'q_'+mk,'a_'+mk])); z=w[w.f_n.notna()]
    if len(z)<100: print(mk,'n',len(z)); continue
    print(f'== {mk} n{len(z)} weights {tt.round(2)} log loss market {ll(z.mk,z.y):.4f} old {ll(z.f_q,z.y):.4f} new {ll(z.f_n,z.y):.4f}')
    for v,l in(('q','old'),('n','NEW')):
        for e in(.02,.04): rep(f'  {l} under {e}',z[z['f_'+v]-z.beu>e],'under'); rep(f'  {l} over {e}',z[1-z['f_'+v]-z.beo>e],'over')
Z=pd.concat(Zs); Z.to_pickle('ZS.pkl')
print('\nHOT/COLD SHOOTING, no model (all lines 2023-24 on)'); 
for mk in('Points','3-pointers','Pts+Reb+Ast'):
    z=Z[Z.mkt==mk]; l=z.luck3 if mk=='3-pointers' else z.luck
    for n,k in(('hot, top 10% lucky',l.rank(pct=True)>.9),('cold, bottom 10%',l.rank(pct=True)<.1)): rep(f' {mk} under | {n}',z[k],'under'); rep(f' {mk} over  | {n}',z[k],'over')
