from m2 import *
from t3 import dec
ll=lambda p,y:-np.mean(np.where(y,np.log(np.clip(p,.02,.98)),np.log(np.clip(1-p,.02,.98))))
A=pd.read_pickle('nfr.pkl');A=A[(A.season==2025)&(A.book=='ESPN BET')&A.o.notna()&A.u.notna()].copy();A['per']=A.per.map({'q1':'1','h1':'h1'});K={'pass':'py','rush':'ry','rec':'cy'}
out=[]
for nm,older,fe in(('lines only',False,None),('plus older seasons',True,None),('no player / opponent habits',True,[f for f in FE if f not in('own','ownn','oppr')])):
    r=[]
    for k,s in K.items():
        M=fit(s,'2025-08-01',older,FEAT=fe)
        for w in('op','cur'):
            z=A[(A.k==k)&(A.when==w)].copy();z['p']=predict(M,s,z);r.append(z[z.p.notna()])
    r=pd.concat(r);r=r[r.act!=r.line];io,iu=1/dec(r.o),1/dec(r.u);r['b']=io/(io+iu);r['y']=r.act>r.line
    for w,z in r.groupby('when'):
        zz=z.assign(eo=z.p*dec(z.o)-1,eu=(1-z.p)*dec(z.u)-1);zz['e']=zz[['eo','eu']].max(axis=1);zz['ret']=np.where(zz.eo>zz.eu,np.where(zz.y,dec(zz.o)-1,-1),np.where(~zz.y,dec(zz.u)-1,-1))
        mix=ll((z.p+z.b)/2,z.y)
        print(f'{nm:28}',w,len(z),'log loss ours',round(ll(z.p,z.y),4),'book',round(ll(z.b,z.y),4),'half and half',round(mix,4),'|',{f'>{c:.0%}':(int((zz.e>c).sum()),f'{zz[zz.e>c].ret.mean():+.1%}') for c in(0,.05,.1)},{f'{a}{b}':f'{v[v.e>.03].ret.mean():+.0%}/{(v.e>.03).sum()}' for (a,b),v in zz.groupby(['k','per'])})
