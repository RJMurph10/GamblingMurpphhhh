import pandas as pd,numpy as np
from t3 import dec
ll=lambda p,y:-np.mean(np.where(y,np.log(np.clip(p,.02,.98)),np.log(np.clip(1-p,.02,.98))))
lg=lambda p:np.log(np.clip(p,.01,.99)/(1-np.clip(p,.01,.99)))
def prep(R):
    R=R[R.p.notna()&(R.act!=R.line)].copy();io,iu=1/dec(R.o),1/dec(R.u);R['b']=io/(io+iu);R['y']=R.act>R.line;R['mix']=1/(1+np.exp(-(lg(R.p)+lg(R.b))/2));R['cost']=io+iu-1
    for q,c in(('p','our'),('mix','mixd')):
        eo,eu=R[q]*dec(R.o)-1,(1-R[q])*dec(R.u)-1;R['e_'+c]=np.maximum(eo,eu);R['side']=np.where(eo>eu,'o','u');R['r_'+c]=np.where(eo>eu,np.where(R.y,dec(R.o)-1,-1),np.where(~R.y,dec(R.u)-1,-1));R['s_'+c]=R.side
    return R
def best(z,c): return z.sort_values('e_'+c,ascending=False).drop_duplicates(['game','id','s','per'])
A,B=prep(pd.read_pickle('R25.pkl')),prep(pd.read_pickle('R26.pkl'))
if __name__=='__main__':
    for nm,R in(('2025',A),('2026',B)):
        for w in('op','cur'):
            z=R[R.when==w];print('==',nm,{'op':'first price','cur':'last price'}[w],len(z),'log loss ours',round(ll(z.p,z.y),4),'book',round(ll(z.b,z.y),4),'mix',round(ll(z.mix,z.y),4),'book cut',f'{z.cost.median():.1%}')
            for c,lab in(('our','ours'),('mixd','mix')):
                x=best(z,c);print('  ',lab,{f'>{t:.0%}':f"{(x['e_'+c]>t).sum()} {x[x['e_'+c]>t]['r_'+c].mean():+.1%}" for t in(0,.02,.05,.1)})
            x=best(z,'mixd');x=x[x.e_mixd>0]
            print('   mix>0 by part',{k:f'{len(v)} {v.r_mixd.mean():+.0%}' for k,v in x.groupby('per')},'by stat',{k:f'{len(v)} {v.r_mixd.mean():+.0%}' for k,v in x.groupby('s')},'side',{k:f'{len(v)} {v.r_mixd.mean():+.0%}' for k,v in x.groupby('s_mixd')},'book',{k:f'{len(v)} {v.r_mixd.mean():+.0%}' for k,v in x.groupby('book')})
            if nm=='2026': print('   log loss by stat (ours/book)',{k:(len(v),round(ll(v.p,v.y),3),round(ll(v.b,v.y),3)) for k,v in z.groupby('s')},{k:(len(v),round(ll(v.p,v.y),3),round(ll(v.b,v.y),3)) for k,v in z.groupby('per')})
    z=pd.concat([A,B]);z=z[z.when=='cur'];z['bin']=pd.cut(z.p,[0,.3,.4,.5,.6,.7,1]);print(z.groupby('bin').agg(n=('y','size'),said=('p','mean'),hit=('y','mean'),book=('b','mean')).round(3).to_string())
