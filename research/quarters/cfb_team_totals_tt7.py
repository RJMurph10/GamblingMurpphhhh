import pandas as pd,numpy as np
L=pd.read_pickle('cfbttL.pkl');A=pd.read_pickle('cfbold.pkl')
L['team']=np.where(L.home,L.hn,L.an);L['opp']=np.where(L.home,L.an,L.hn)
cnt=pd.concat([L.drop_duplicates('id').hn,L.drop_duplicates('id').an]).value_counts();L['fcs']=L.opp.map(cnt)<8
L['r']=L.ro
def rep(z): return f"{(z.r>0).sum()}-{(z.r<0).sum()} {z.r.sum():+.1f}u {z.r.mean():+.0%} ["+' '.join(f"{int(s)%100}:{(q.r>0).sum()}-{(q.r<0).sum()} {q.r.mean():+.0%}" for s,q in z.groupby('season'))+']' if len(z) else '-'
B=L[L.sp<=-35]
print(B[B.bk=='dk'].line.describe().round(1).to_dict())
def sh(n,f): 
    print('\n'+n)
    for b in('dk','op','fd'): print('  ',b,rep(B[(B.bk==b)&f(B)]))
sh('all 35+',lambda z:z.sp<0)
for a,c in((0,38),(38,42.1),(0,42.1),(42.1,46),(46,50),(50,90)): sh(f'team total {a}-{c}',lambda z:(z.line>a)&(z.line<=c))
sh('home',lambda z:z.home);sh('road',lambda z:~z.home)
sh('home & <=42',lambda z:z.home&(z.line<=42));sh('home & <=45',lambda z:z.home&(z.line<=45));sh('home & >45',lambda z:z.home&(z.line>45))
print('\ngap line vs implied');
for a,c in((-9,-1),(-1,0),(0,1),(1,9)): sh(f'line-implied {a}..{c}',lambda z:(z.gap>=a)&(z.gap<c))
print('\nprice');sh('-120 or better',lambda z:z.o>=-120);sh('worse',lambda z:z.o<-120)
print('\nspread 28-35 with low line'); 
for b in('dk','op','fd'): z=L[(L.bk==b)&(L.sp<=-28)&(L.sp>-35)];print('  ',b,'<=40',rep(z[z.line<=40]),'| >40',rep(z[z.line>40]))
print('\nNOTRE DAME team totals')
N=L[L.team.str.contains('Notre Dame')]
for n,f in(('all',N.sp<99),('home',N.home),('home fav 20+',N.home&(N.sp<=-20)),('fav 28+',N.sp<=-28),('fav 35+',N.sp<=-35)):
    print(n,{b:rep(N[f&(N.bk==b)]) for b in('dk','op','fd')})
z=N[(N.bk=='dk')&N.sp.le(-20)];print(z[['season','t','opp','home','sp','tot','line','o','pts','r']].sort_values('t').to_string())
print('\nteams 35+ dk',B[B.bk=='dk'].groupby('team').r.agg(['size','sum']).sort_values('size',ascending=False).head(15).round(1).to_string())
# older seasons, estimated
X=lambda q:np.c_[np.ones(len(q)),q.sp,q.sp**2,q.tot,q.sp*q.tot];w=L[(L.bk=='dk')&(L.sp<=-20)];co,*_=np.linalg.lstsq(X(w),w.line,rcond=None)
o=A[A.sp<=-35].copy();o['L']=np.floor(X(o)@co)+.5;o['w']=o.pts>o.L
f=lambda v:f"{v.w.sum()}-{(~v.w).sum()} {v.w.mean():.1%}"
print('\nolder est 2013-23: line<=42',f(o[o.L<=42]),'>42',f(o[o.L>42]),'home<=42',f(o[(o.L<=42)&(o.home==1)]),'home',f(o[o.home==1]),'road',f(o[o.home==0]))
v=o[(o.L<=42)&(o.home==1)];print({int(y):f(g) for y,g in v.groupby('y')})
v=o[(o.y>=2021)];print('2021-23 <=42',f(v[v.L<=42]),'42-46',f(v[(v.L>42)&(v.L<=46)]),'46+',f(v[v.L>46]))
