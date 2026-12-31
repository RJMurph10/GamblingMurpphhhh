import pandas as pd,numpy as np,t3
from t3 import dec
d=t3.load('ncaaf');f=pd.read_pickle('cfbtt.pkl')
def rep(x): 
    x=x[x.r.notna()];return f"{(x.r>0).sum()}-{(x.r<0).sum()} {x.r.sum():+.1f}u {x.r.mean():+.1%} "+' '.join(f"{int(s)%100}:{q.r.mean():+.0%}({len(q)})" for s,q in x.groupby('season')) if len(x) else '-'
def ret(w,pu,p): p=pd.to_numeric(p,errors='coerce').astype(float); return np.where(np.isnan(p)|(np.abs(p)<100)|(np.abs(p)>250),np.nan,np.where(pu,0,np.where(w,dec(p)-1,-1)))
def make(per,b):
    z=d[(d.per==per)&(d.fs.abs()>=28)].copy();h=(z.fs<0).values;z['F']=z.fs.abs();z['homef']=h
    sp=np.where(h,-z[b+'_s'],z[b+'_s']);M=np.where(h,z.h-z.a,z.a-z.h);z['sp']=ret(M>sp,M==sp,np.where(h,z[b+'_sh'],z[b+'_sa']));z.loc[np.isnan(sp),'sp']=np.nan;z['hl']=sp;z['pr']=np.where(h,z[b+'_sh'],z[b+'_sa']).astype(float)
    tl=np.where(h,z[b+'_ht'],z[b+'_at']);P=np.where(h,z.h,z.a);z['tt']=ret(P>tl,P==tl,np.where(h,z[b+'_hto'],z[b+'_ato']));z.loc[np.isnan(tl),'tt']=np.nan
    ol=np.where(h,z[b+'_at'],z[b+'_ht']);Q=np.where(h,z.a,z.h);z['ou']=ret(Q<ol,Q==ol,np.where(h,z[b+'_atu'],z[b+'_htu']));z.loc[np.isnan(ol),'ou']=np.nan
    T=z[b+'_t'];z['ov']=ret(z.h+z.a>T,z.h+z.a==T,z[b+'_to']);z.loc[T.isna(),'ov']=np.nan
    return z
for per in('firstquarter','firsthalf'):
    for b in('dk','op','fd','co'):
        z=make(per,b);z=z[z.F>=35]
        for c,n in(('sp','spread'),('tt','fav team total over'),('ou','dog team total under'),('ov','total over')): print(per,b,n,rep(z.assign(r=z[c])))
z=make('firsthalf','dk');z=z[z.F>=35].copy();z['r']=z.sp;print('--- 1H tune, DK')
cnt=pd.concat([d.drop_duplicates('id').hn,d.drop_duplicates('id').an]).value_counts();z['fcs']=pd.Series(np.where(z.fs<0,z.an,z.hn),index=z.index).map(cnt)<8
for n,k in(('all',z.F>0),('price -115 or better',z.pr>=-115),('price worse',z.pr<-115),('home',z.homef),('road',~z.homef),('total 55+',z.ft>=55),('total <55',z.ft<55),('week 1-4',z.date.dt.month.isin([8,9])&(z.date.dt.day<=30)),('later',z.date.dt.month>=10),('35-42',z.F<42),('42+',z.F>=42),('half line/full <.6',z.hl/z.F<.6),('half line/full >=.6',z.hl/z.F>=.6),('FCS',z.fcs),('FBS',~z.fcs)): print(f'{n:22}',rep(z[k]))
# same games: 1H and full game team total and full game spread
f['F']=np.nan;L=pd.read_pickle('cfbttL.pkl');t=L[(L.bk=='dk')&(L.sp<=-35)][['id','season','ro','line','o']];j=z[['id','r']].merge(t,on='id');print('both available',len(j),'corr',np.corrcoef(j.r.fillna(0),j.ro)[0,1].round(2),'both won',((j.r>0)&(j.ro>0)).sum(),'both lost',((j.r<0)&(j.ro<0)).sum())
rows=[];
for b in('dk','op'):
    q=pd.read_pickle('cfbtt.pkl');s=pd.to_numeric(q[b+'_s'],errors='coerce');q=q[s.abs()>=35].copy();s=s[s.abs()>=35];m=np.where(s<0,q.fh-q.fa,q.fa-q.fh);p=pd.to_numeric(q[b+'_sh'],errors='coerce');print('full-game spread, 35+ fav',b,(m>s.abs()).sum(),(m<s.abs()).sum())
L['r']=L.ro;print('--- team total over tune')
for lo,hi in((28,31),(31,35),(35,38),(38,42),(42,46),(46,60)): print(lo,hi,{b:rep(L[(L.bk==b)&(L.sp<=-lo)&(L.sp>-hi)]) for b in('dk','op')})
q=L[(L.sp<=-35)&(L.bk=='dk')];q=q.assign(fcs=q.opp.map(cnt)<8) if 'opp' in q else q.assign(fcs=pd.Series(np.where(q.home,q.an,q.hn),index=q.index).map(cnt)<8)
for n,k in(('home',q.home),('road',~q.home),('FCS',q.fcs),('FBS',~q.fcs),('total<55',q.tot<55),('total 55+',q.tot>=55),('price>=-115',q.o>=-115),('price worse',q.o<-115),('line<45',q.line<45),('45+',q.line>=45)): print(f'{n:14}',rep(q[k]))
