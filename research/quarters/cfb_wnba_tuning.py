import pandas as pd,numpy as np,t3,re
exec(open('t16.py').read().split("print('-------- FCS')")[0].replace('print(','(lambda *a,**k:None)('))
print('=== college football 1st half favorite, 35+')
z['fcs']=np.where(z.fs<0,z.an,z.hn);z['fcs']=z.fcs.map(cnt)<8
def rec(v,b):
    L=np.where(v.fs<0,-v[b+'_s'],v[b+'_s']);p=np.where(v.fs<0,v[b+'_sh'],v[b+'_sa']).astype(float);k=~np.isnan(L)&~np.isnan(p)&(np.abs(p)>=100);w=v.M.values-L;u=np.where(w==0,0,np.where(w>0,t3.dec(p)-1,-1));return pd.DataFrame(dict(y=v.season.values,u=u))[k]
f=lambda x:f"{(x.u>0).sum()}-{(x.u<0).sum()} {x.u.sum():+.1f}u {x.u.mean():+.1%} "+str({int(y):f'{(g.u>0).sum()}-{(g.u<0).sum()} {g.u.mean():+.0%}' for y,g in x.groupby('y')})
al=d[(d.per=='firsthalf')&d.fs.notna()].copy();al['F']=al.fs.abs();al['M']=np.where(al.fs<0,al.h-al.a,al.a-al.h);al['fcs']=pd.Series(np.where(al.fs<0,al.an,al.hn),index=al.index).map(cnt)<8
for b in('dk','op','fd'):
    for nm,k in(('35+',al.F>=35),('33+',al.F>=33),('38+',al.F>=38),('40+',al.F>=40),('30-35',(al.F>=30)&(al.F<35)),('35+ FCS',(al.F>=35)&al.fcs),('35+ FBS',(al.F>=35)&~al.fcs)): print(b,nm,f(rec(al[k],b)))
x=o[o.F>=35];print('estimated line by year 35+',{int(y):f'{(v.M>v.L).sum()}-{(v.M<v.L).sum()}' for y,v in x.groupby('y')})
print('=== WNBA 1Q road dogs 8.5+');w=t3.load('wnba')
for b in('dk','op','fd','co'):
    for c in(-6.5,-7.5,-8.5,-10):
        q=w[(w.per=='firstquarter')&(w.fs<c)&w[b+'_ma'].notna()];p=q[b+'_ma'].astype(float);u=np.where(q.a==q.h,0,np.where(q.a>q.h,t3.dec(p)-1,-1));print(b,c,f(pd.DataFrame(dict(y=q.season.values,u=u))))
