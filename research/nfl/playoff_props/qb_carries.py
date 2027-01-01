import pandas as pd,numpy as np
exec(open('real2.py').read().split("for pos,mk,lo")[0])
D=pd.read_pickle('d.pkl');D=D[(D.position=='QB')&(D.attempts>=10)].sort_values(['player_id','season','week']);g=D.groupby(['player_id','season']);D['av']=(g.carries.cumsum()-D.carries)/g.cumcount().clip(lower=1);D['k']=nm(D.player_display_name)
q=d[(d.position=='QB')&(d.mkt=='Carries')&(d.act!=d.line)].merge(D[['season','week','k','av','home']],on=['season','week','k'])
def go(l,z):
    pr=z.over.where(z.over.abs()>=100).fillna(-115);w=z.act>z.line;u=np.where(w,pr.map(pay),-1);print(l,f"{w.sum()}-{(~w).sum()} {u.sum():+.1f}u {100*u.mean() if len(u) else 0:+.0f}%")
for a in(0,3,4,5,6):
  for nme,z in(('post',q[q.post]),('reg',q[~q.post])):
    z=z[(z.av>=a)];zz=z[~(z.over<-150)];go(f'avg {a}+ {nme} all prices',z);go(f'avg {a}+ {nme} -150 or better',zz)
O=pd.read_pickle('out.pkl')['QB carries (all)'];p=O[O.post&(O.av>=5)];print(p.groupby(pd.cut(p.season,[1998,2009,2017,2025])).under.agg(['size','mean']));print('QBs',p.player_display_name.value_counts().head(8).to_dict())
top=p.player_display_name.value_counts().index[:5];z=p[~p.player_display_name.isin(top)];print('without top five',(1-z.under).sum(),z.under.sum())
print('===')
z=q[q.post&(q.av>=5)&~(q.over<-150)]
for s,x in z.groupby('season'):go(f'{s}',x)
P=pd.read_pickle('out.pkl')['QB carries (4+ a game)'];p=P[P.post&(P.av>=5)];print(len(p),(1-p.under).sum(),p.under.sum())
