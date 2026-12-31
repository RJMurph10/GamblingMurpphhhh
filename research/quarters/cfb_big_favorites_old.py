import pandas as pd,numpy as np,t3
s=open('t13.py').read();import json,gzip
exec(s[s.index("m=pd.read_parquet('/tmp/cf/m.parquet')"):s.index('cfb=pd.DataFrame')].replace("R.append([","R.append([y,r[0],int(r[7])]+["))
c=pd.DataFrame(R,columns=['y','id','neu','fs','ft']+[f'{c}{i}' for i in(1,2,3,4) for c in'mt']+['mh','th'])
d=t3.load('ncaaf');z=d[(d.per=='firsthalf')&d.fs.notna()].copy();z['l']=z.dk_s.fillna(z.co_s);z=z[z.l.notna()]
z['F']=z.fs.abs();z['L']=-z.l*np.sign(-z.fs)*-1*-1;z['L']=np.where(z.fs<0,-z.l,z.l);z['M']=np.where(z.fs<0,z.h-z.a,z.a-z.h);z['T']=z.ft
b=[0,7,14,21,24.5,28,31.5,35,38.5,42,49,70]
g=z.groupby(pd.cut(z.F,b));print(pd.DataFrame(dict(n=g.size(),full=g.F.mean(),line=g.L.mean(),real=g.M.mean(),cover=g.apply(lambda x:f'{(x.M>x.L).sum()}-{(x.M<x.L).sum()}'))).round(1).to_string())
# the books' 1st-half number as a function of the full spread and total, 2024-26, applied to 2013-23
X=np.c_[np.ones(len(z)),z.F,z['F']**2,z['T'],z.F*z['T']];co,*_=np.linalg.lstsq(X,z.L,rcond=None);print('half-line fit error',np.std(z.L-X@co).round(2),'at 28+',np.std((z.L-X@co)[z.F>=28]).round(2))
o=c[c.y<2024].copy();o['F']=o.fs.abs();o['L']=np.c_[np.ones(len(o)),o.F,o.F**2,o.ft,o.F*o.ft]@co;o['M']=o.mh*np.sign(-o.fs)
g=o[o.F>0].groupby(pd.cut(o.F,b));print('2013-23, estimated line');print(pd.DataFrame(dict(n=g.size(),line=g.L.mean(),real=g.M.mean(),cover=g.apply(lambda x:f'{(x.M>x.L).sum()}-{(x.M<x.L).sum()} {np.mean(x.M>x.L):.1%}'))).round(1).to_string())
x=o[o.F>=35];print('35+ by year',{y:f'{(v.M>v.L).sum()}-{(v.M<v.L).sum()}' for y,v in x.groupby('y')});print('FBS-only file; 35+ n',len(x))
# who are the 35+ games: against FCS or not
fbs={i for y in range(2013,2026) for r in json.load(open(f'/home/claude/nbaprops/src/data/cfb/seasons/{y}.json')) if 0 for i in r[3:5]}
q=z[z.F>=35].copy();q['w']=np.sign(q.M-q.L);q['dog']=np.where(q.fs<0,q.an,q.hn);cnt=pd.concat([d.drop_duplicates('id').hn,d.drop_duplicates('id').an]).value_counts();q['fcs']=q.dog.map(cnt)<8
print('vs FCS-type opponents',q.groupby(['fcs','season']).w.agg(w=lambda s:(s>0).sum(),l=lambda s:(s<0).sum()).to_string())
q['p']=np.where(q.fs<0,q.dk_sh,q.dk_sa);print('price',q.p.describe().round(0).to_dict());print('home fav',q.groupby(q.fs<0).w.agg(w=lambda s:(s>0).sum(),l=lambda s:(s<0).sum()).to_string())
print('full game favorite in the same games',((np.where(q.fs<0,q.fh-q.fa,q.fa-q.fh)>q.F).sum()),((np.where(q.fs<0,q.fh-q.fa,q.fa-q.fh)<q.F).sum()))
print('-------- FCS')
J=json.load(open('/home/claude/nbaprops/src/data/cfb/fcs-teams.json'));Q=[]
for y in range(2013,2026):
    rows=json.load(open(f'/home/claude/nbaprops/src/data/cfb/seasons/{y}.json'));n=pd.Series([t for r in rows for t in r[3:5]]).value_counts()
    for r in rows:
        f=n[r[3]]<5 or n[r[4]]<5
        if f and r[8] is not None: Q.append((y,r[0],abs(r[8]),(r[6]-r[5])*np.sign(-r[8]) if r[8] else 0))
Q=pd.DataFrame(Q,columns='y id F M'.split());print('full game vs FCS',Q.groupby('y').size().to_dict())
for lo,hi in((0,14),(14,21),(21,28),(28,35),(35,42),(42,99),(28,99)):
    v=Q[(Q.F>=lo)&(Q.F<hi)];a=v[v.y<2024];print(f'full-game favorite {lo}-{hi}: 2013-23 {(a.M>a.F).sum()}-{(a.M<a.F).sum()}  2024-25 {(v.y>=2024).sum()} bets {((v.M>v.F)&(v.y>=2024)).sum()}-{((v.M<v.F)&(v.y>=2024)).sum()}')
o2=o.merge(Q[['id']].drop_duplicates(),on='id');v=o2[o2.F>=35];print('1st half est. line, FCS 35+, 2013-23',(v.M>v.L).sum(),(v.M<v.L).sum(),{y:f'{(w.M>w.L).sum()}-{(w.M<w.L).sum()}' for y,w in v.groupby('y')})
v=o2[(o2.F<35)&(o2.F>=20)];print('FCS 20-35',(v.M>v.L).sum(),(v.M<v.L).sum());v=o[(o.F>=35)&~o.id.isin(Q.id)];print('FBS opponents 35+',(v.M>v.L).sum(),(v.M<v.L).sum())
z['fcs']=np.where(z.fs<0,z.an,z.hn);z['fcs']=z.fcs.map(cnt)<8
for lo,hi in((14,28),(28,35),(35,42),(42,99)):
    v=z[z.fcs&(z.F>=lo)&(z.F<hi)];print('2024-26 1H vs FCS',lo,hi,(v.M>v.L).sum(),(v.M<v.L).sum())
v=z[z.fcs&(z.F>=35)];fm=np.where(v.fs<0,v.fh-v.fa,v.fa-v.fh);print('same games full',(fm>v.F).sum(),(fm<v.F).sum());sh=(v.M-v.L)/1;print('2H margin beyond',np.mean(fm-v.M-(v.F-v.L)).round(1),'1H beyond',np.mean(v.M-v.L).round(1))
