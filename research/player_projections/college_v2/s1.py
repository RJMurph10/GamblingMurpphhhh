from sc import *
ll=lambda w,p:-(w*np.log(p.clip(.02,.98))+(1-w)*np.log(1-p.clip(.02,.98))).mean()
R['pp']=np.where(R.m.isin(['Rush yds','Carries','Rec yds','Receptions','Longest rec','Longest rush','Rush+Rec yds']),R.pos,'')
print('log loss: old / new / book  (lower is better)')
for (m,p),q in R.groupby(['m','pp']):
    a,b=q[q['var']=='A'],q[q['var']=='B']
    if len(b)>=60: print(f'{m} {p} n={len(b)}: {ll(a.wu,a.pu):.4f} {ll(b.wu,b.pu):.4f} {ll(b.wu,b.pb):.4f}')
for v in 'AB':
    q=R[(R['var']==v)&~R.bowl]; Q=q[q.m.isin(['Pass yds','Pass att','Completions','Pass TDs'])]
    for t in(.05,.1,.15,.2,.3): sh(f'{v} QB passing unders {t:.0%}+',Q[Q.eu>=t])
B=R[(R['var']=='B')&~R.bowl]; print('NEW MODEL, regular season, edge 10%+')
for (m,p),q in B.groupby(['m','pp']):
    if len(q)>=60: sh(f'under {m} {p}',q[q.eu>=.1]); sh(f'over  {m} {p}',q[q.eo>=.1],'o')
