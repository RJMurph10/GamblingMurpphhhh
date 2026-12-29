import pandas as pd,numpy as np
F=pd.read_pickle('F.pkl'); X,Y=pd.read_pickle('/home/claude/mb/XY.pkl'); g=pd.read_pickle('/home/claude/mb/G3.pkl')
X['game_id']=g.loc[X.i].game_id.values; U=X[X.side=='under'].merge(F[['game_id','home','ppo','ns','pen','cst','dan','odan']].rename(columns={'home':'home_','ppo':'ppo_','ns':'ns_','pen':'pen_','dan':'dan_'}),on=['game_id','home_'],how='left')
def ln(q):
    c=q[q.pc.notna()]; return f'{(q.p>0).sum()}-{(q.p<0).sum()} {q.p.sum():+.1f}u {100*q.p.mean():+.1f}% ('+' '.join(f'{100*v.p.mean():+.0f}%/{len(v)}' for y,v in q.groupby('s'))+f') close {100*c.pc.mean():+.1f}%'
H=U[(U.mkt=='Hits allowed')&(U.pr>=-200)&(U.line>=4)]; w=H[(H.ppo_>=6)&(H.ns_>=4)]
print('WASTEFUL hits under, full data',ln(w)); print('   old def',ln(H[H.ps_inefficient])); print('   both',ln(w[w.ps_inefficient])); print('   new only',ln(w[~w.ps_inefficient])); print('   old only',ln(H[H.ps_inefficient&~((H.ppo_>=6)&(H.ns_>=4))]))
for t in(5.4,5.6,5.8,6,6.2,6.4): print('   ',t,ln(H[(H.ppo_>=t)&(H.ns_>=4)]))
for n in(2,3,4,6,8): print('    starts',n,ln(H[(H.ppo_>=6)&(H.ns_>=n)]))
E=U[(U.mkt=='Earned runs allowed')]; m=F.pen[F.s.between(2012,2025)].median(); m2=E.pen_[E.s<2026].median(); print('cuts',m,m2)
for n,c in(('median all yrs',m),('median 24-25',m2),('zero',0)):
    D=E[(E.night==0)&(E.tot<=8.5)]; print('PEN ER under',n,ln(D[D.pen_<=c])); print('    worse half',ln(D[D.pen_>c]))
D=E[(E.night==0)&(E.tot<=8.5)]
for a,b in((-9,-1),(-1,-.5),(-.5,0),(0,.5),(.5,1),(1,9)): print('   pen',a,b,ln(D[(D.pen_>a)&(D.pen_<=b)]))
print('   night, better half',ln(E[(E.night==1)&(E.tot<=8.5)&(E.pen_<=m)])); print('   all day',ln(E[E.night==0])); 
# mechanism before 2024: actual vs simple projection
from numpy.linalg import lstsq
Z=F[(F.ns>=4)&(F.s!=2020)].copy(); lg=Z.groupby('s')[['h','er','o']].transform('mean')
for y,ex in(('h','ah'),('er','aer')):
    M=np.c_[np.ones(len(Z)),Z[ex],Z.ao,Z.home,lg[y]]; tr=(Z.s<=2023).values; b=lstsq(M[tr],Z[y].values[tr],rcond=None)[0]; Z['r_'+y]=Z[y]-M@b
def m_(q,c): return f'{q[c].mean():+.3f} se {q[c].std()/len(q)**.5:.3f} n{len(q)}'
for l,k in(('2011-17',Z.s.between(2011,2017)),('2018-23',Z.s.between(2018,2023)),('2024-26',Z.s>=2024)):
    q=Z[k]; print(l,'| wasteful hits vs expected',m_(q[q.ppo>=6],'r_h'),'| efficient',m_(q[q.ppo<=5],'r_h'),'| day good pen ER',m_(q[(~q.night)&(q.pen<=m)],'r_er'),'| day bad pen',m_(q[(~q.night)&(q.pen>m)],'r_er'),'| night good pen',m_(q[q.night&(q.pen<=m)],'r_er'))
U.to_pickle('U.pkl')
