import pandas as pd,numpy as np
from t3 import dec
L=pd.read_pickle('cfbttL.pkl');A=pd.read_pickle('cfbold.pkl')
def rep(z,c): return f"{(z[c]>0).sum()}-{(z[c]<0).sum()} {z[c].sum():+.1f}u {z[c].mean():+.1%} "+' '.join(f"{int(s)%100}:{q[c].mean():+.0%}({len(q)})" for s,q in z.groupby('season'))
cnt=pd.concat([L.drop_duplicates('id').hn,L.drop_duplicates('id').an]).value_counts();L['opp']=np.where(L.home,L.an,L.hn);L['fcs']=L.opp.map(cnt)<8
print('BIG FAVORITE TEAM TOTAL OVER')
for c in(17,21,24.5,28,31.5,35,38,42):
    print(c,{b:rep(L[(L.bk==b)&(L.sp<=-c)],'ro') for b in('dk','op','fd','co')})
print('28+ vs FCS',{b:rep(L[(L.bk==b)&(L.sp<=-28)&L.fcs],'ro') for b in('dk','op','fd')});print('28+ vs FBS',{b:rep(L[(L.bk==b)&(L.sp<=-28)&~L.fcs],'ro') for b in('dk','op','fd')})
z=L[(L.bk=='dk')&(L.sp<=-28)];print('gap line-implied',z.gap.describe().round(2).to_dict(),'price',z.o.median())
# how books set the number for big favorites -> older seasons
X=lambda q:np.c_[np.ones(len(q)),q.sp,q.sp**2,q.tot,q.sp*q.tot];w=L[(L.bk=='dk')&(L.sp<=-20)];co,*_=np.linalg.lstsq(X(w),w.line,rcond=None);print('fit err',np.std(w.line-X(w)@co).round(2))
o=A[A.sp<=-28].copy();o['L']=np.floor(X(o)@co)+.5;print('older seasons, estimated line',f'{(o.pts>o.L).sum()}-{(o.pts<o.L).sum()}',{int(y):f'{(v.pts>v.L).sum()}-{(v.pts<v.L).sum()}' for y,v in o.groupby('y')})
o=A[A.sp<=-35].copy();o['L']=np.floor(X(o)@co)+.5;print('35+',f'{(o.pts>o.L).sum()}-{(o.pts<o.L).sum()}',{int(y):f'{(v.pts>v.L).sum()}-{(v.pts<v.L).sum()}' for y,v in o.groupby('y')})
print('UNDER 17.5-20.5 by line');
for b in('dk','op','fd','co'):
    print(b,{l:rep(L[(L.bk==b)&(L.line==l)],'ru') for l in(16.5,17.5,18.5,19.5,20.5,21.5)})
o=A.copy();o['L']=np.floor(o.imp)+.5;print('older: line = implied',{l:f"{(v.pts<l).sum()}-{(v.pts>l).sum()} {(v.pts<l).mean():.1%}" for l in np.arange(10.5,45,1) for v in[o[o.L==l]]})
print('CFB 17.5-20.5 all',{b:rep(L[(L.bk==b)&L.line.between(17.5,20.5)],'ru') for b in('dk','op','fd','co')}); print('27.5/28.5-30.5 under',{b:rep(L[(L.bk==b)&L.line.between(28,31)],'ru') for b in('dk','op','fd','co')})
v=o[o.L.between(17.5,20.5)];print('older 17.5-20.5 by yr',{int(y):f'{(q.pts<q.L).sum()}-{(q.pts>q.L).sum()}' for y,q in v.groupby('y')},f'{(v.pts<v.L).mean():.1%}')
# opener against close
P=L.pivot_table(index=['id','home','season'],columns='bk',values=['line','o','u','ro','ru'],aggfunc='first');P.columns=['_'.join(c) for c in P.columns];P=P.reset_index();q=P.dropna(subset=['line_op','line_fd','line_dk'])
print('books apart (DK v FD), bet the better number'); 
for t in(1,2,3): 
    k=q[(q.line_fd-q.line_dk)>=t];r=pd.concat([k.assign(r=k.ro_dk),k.assign(r=k.ru_fd)]);k2=q[(q.line_dk-q.line_fd)>=t];r2=pd.concat([k2.assign(r=k2.ro_fd),k2.assign(r=k2.ru_dk)]);print(t,rep(pd.concat([r,r2]),'r'))
