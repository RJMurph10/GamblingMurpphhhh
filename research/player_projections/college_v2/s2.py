from sc import *
B=R[(R['var']=='B')&~R.bowl]; W=R[(R['var']=='B')&R.bowl]
QB=['Pass yds','Pass att','Completions','Pass TDs']
def one(q): return q.sort_values('eu',ascending=False).drop_duplicates(['d','k'])
def ci(q,s='u'):
    g=q.groupby(['d','k'])['r'+s].agg(['sum','size']).values; rg=np.random.default_rng(2); b=[(lambda z:z[:,0].sum()/z[:,1].sum())(g[rg.integers(0,len(g),len(g))]) for _ in range(3000)]; return np.percentile(b,[2.5,97.5]).round(3)
G={'QB passing':B.m.isin(QB),'WR rec yds':(B.m=='Rec yds')&(B.pos=='WR'),'TE rec yds':(B.m=='Rec yds')&(B.pos=='TE'),'RB rec yds':(B.m=='Rec yds')&(B.pos=='RB'),'WR catches':(B.m=='Receptions')&(B.pos=='WR'),'TE catches':(B.m=='Receptions')&(B.pos=='TE'),'RB catches':(B.m=='Receptions')&(B.pos=='RB'),'RB rush yds':(B.m=='Rush yds')&(B.pos=='RB')}
for n,i in G.items():
    q=B[i&(B.u>=-160)]; print('##',n)
    for t in(.1,.15,.2,.3): sh(f' model {t:.0%}+',q[q.eu>=t])
    sh(' current rule',q[(q.gap<=-.2)&(q.ng>=4)]); sh(' both (model 10%+)',q[(q.gap<=-.2)&(q.ng>=4)&(q.eu>=.1)]); sh(' rule yes, model no',q[(q.gap<=-.2)&(q.ng>=4)&(q.eu<.1)]); sh(' model 15%+, rule no',q[(q.eu>=.15)&~((q.gap<=-.2)&(q.ng>=4))])
Q=B[B.m.isin(QB)&(B.u>=-160)&(B.eu>=.15)]; sh('QB 15%+ one per game',one(Q)); print('ci all',ci(Q),'2026',ci(Q[Q.yr==2026])); 
q=Q[Q.yr==2026]; h=q.t<pd.Timestamp('2026-10-20',tz='UTC'); sh('2026 first half',q[h]); sh('2026 second half',q[~h]); print('distinct QBs',Q.k.nunique(), 'top5 share',Q.groupby('k').ru.sum().nlargest(5).round(1).to_dict())
C=B[B.pos.isin(['WR','TE','RB'])&B.m.isin(['Rec yds','Receptions'])&(B.u>=-160)]
for t in(.1,.15,.2): q=C[C.eu>=t]; sh(f'receiving, all {t:.0%}+',q); sh('  one per player',one(q)); print('  ci',ci(q),'2026',ci(q[q.yr==2026]))
sh('bowls QB 15%+',W[W.m.isin(QB)&(W.eu>=.15)]); sh('bowls receiving 15%+',W[W.m.isin(['Rec yds','Receptions'])&(W.eu>=.15)])
