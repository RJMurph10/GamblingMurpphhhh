import pandas as pd,numpy as np
from t3 import dec
d=pd.read_pickle('cfbtt.pkl')
for c in d.columns:
    if c[:2] in('dk','fd','op','co','mg','cz'): d[c]=pd.to_numeric(d[c],errors='coerce')
L=[]
for b in('dk','fd','op','co','mg'):
    for s in('h','a'):
        x=d[['id','t','season','ty','wk','hn','an']].copy();x['bk']=b;x['home']=s=='h';x['line']=d[f'{b}_{s}t'];x['o']=d[f'{b}_{s}to'];x['u']=d[f'{b}_{s}tu'];x['pts']=d.fh if s=='h' else d.fa
        for q in(b,'op','dk'):
            sp=d[q+'_s'] if s=='h' else -d[q+'_s'];x['sp_'+('own' if q==b else q)]=sp;x['tot_'+('own' if q==b else q)]=d[q+'_t'];
        x['sp']=x.sp_own;x['tot']=x.tot_own;L.append(x)
L=pd.concat(L);L=L[L.line.notna()&L.o.abs().between(100,250)&L.u.abs().between(100,250)&L.sp.notna()&L.tot.notna()].copy()
io,iu=1/dec(L.o),1/dec(L.u);L['b']=io/(io+iu);L['hold']=io+iu-1
L['imp']=(L.tot-L.sp)/2;L['gap']=L.line-L.imp
L['ro']=np.where(L.pts==L.line,0,np.where(L.pts>L.line,dec(L.o)-1,-1));L['ru']=np.where(L.pts==L.line,0,np.where(L.pts<L.line,dec(L.u)-1,-1))
L=L.reset_index(drop=True);L.to_pickle('cfbttL.pkl')
if __name__=='__main__':
    print(L.groupby(['bk','season']).agg(n=('ro','size'),line=('line','mean'),pts=('pts','mean'),hold=('hold','mean'),o=('ro','mean'),u=('ru','mean'),gap=('gap','std')).round(3).to_string())
    def rep(z,c): y=z.groupby('season')[c].agg(['mean','size']);return f"{(z[c]>0).sum()}-{(z[c]<0).sum()} {z[c].mean():+.1%} "+' '.join(f"{int(s)%100}:{r['mean']:+.0%}({int(r['size'])})" for s,r in y.iterrows())
    L['neg']=0
    C={'all':L.neg==0,'fav':L.sp<0,'dog':L.sp>0,'home fav':(L.sp<0)&L.home,'road fav':(L.sp<0)&~L.home,'home dog':(L.sp>0)&L.home,'road dog':(L.sp>0)&~L.home}
    for a,z in((-60,-28),(-28,-21),(-21,-14),(-14,-7),(-7,0),(0,7),(7,14),(14,21),(21,28),(28,60)): C[f'spread {a}..{z}']=(L.sp>=a)&(L.sp<z)
    for a,z in((0,10),(10,14.6),(14.6,17.6),(17.6,21.1),(21.1,24.6),(24.6,28.1),(28.1,31.6),(31.6,38),(38,70)): C[f'line {a}..{z}']=(L.line>=a)&(L.line<z)
    for a,z in((30,45),(45,50),(50,55),(55,60),(60,90)): C[f'total {a}..{z}']=(L.tot>=a)&(L.tot<z)
    for a,z in((-9,-1.9),(-1.9,-.9),(-.9,-.3),(-.3,.3),(.3,.9),(.9,1.9),(1.9,9)): C[f'line minus implied {a}..{z}']=(L.gap>=a)&(L.gap<z)
    C['early wk1-4']=L.wk.isin(['w01','w02','w03','w04']);C['bowl']=L.wk=='p1'
    for k,m in C.items():
        for b in('dk','op','fd'):
            z=L[m&(L.bk==b)]
            if len(z)>50: print(f'{k:28}{b} over {rep(z,"ro")} | under {rep(z,"ru")}')
