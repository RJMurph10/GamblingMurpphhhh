"""Fits scripts/model-props/nhl_shot_weights.json on every season before this one and reruns the checks on the final code."""
exec(open('/home/claude/xg/prod/bt2.py').read().split("O=[]")[0].replace("import nhl_shots as e, json","import nhl_shots as e, json, time")
  .replace("D=pd.read_pickle('prod/D.pkl')","T_=[pd.read_pickle(f'prod/c{y}.pkl') for y in range(2010,2028)]; Q_=[pd.concat([x[i] for x in T_],ignore_index=True) for i in range(3)]; adj=e.adjust_table(Q_[0]); _,D,_=e.walk(*Q_,adj); D.to_pickle('prod/D.pkl')"))
W=weights(X[(X.season>=2011)&(X.season<2027)]); t=time.time(); _,_,S=e.walk(*Q_,adj,W); print('walk',round(time.time()-t),len(S))
N=pd.concat([S[S.season==s].assign(n_Saves=e.fit_saves(S[S.season<s]).predict(S[S.season==s][e.SAVES])) for s in range(2023,2028)]); N.to_pickle('prod/N.pkl'); print('saves miss',round(((N.n_Saves-N.saves)**2).mean()**.5,3))
r=lambda v:[round(x,6) for x in v]
for k in W: W[k]={**W[k],'mean':r(W[k]['mean']),'scale':r(W[k]['scale']),'coef':r(W[k]['coef']),'intercept':round(W[k]['intercept'],6)}
out=dict(note="Fitted on 2010-11 to 2025-26 by research/nhl/shot_quality/fit.py. adjust: score effects at 5 on 5. win, plain, total: standardized coefficients. Saves: how to blend the projection with the price (nhl.py).",adjust={k:round(v,5) for k,v in adj.items()},**W,Saves=dict(spread=.05,weights=[.0467,.2438,.9407]))
json.dump(out,open('/home/claude/nbaprops/scripts/model-props/nhl_shot_weights.json','w'),indent=1)
for k in('win','total'): print(k,dict(zip(W[k]['columns'],[round(c,3) for c in W[k]['coef']])))
