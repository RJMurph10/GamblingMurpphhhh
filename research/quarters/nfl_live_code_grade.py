from m5 import *
import glob
R=prep(pd.concat([pd.read_pickle(f) for f in glob.glob('live_*.pkl')]));R['y4']=R.day.str[:4].astype(int)*0+R.game.str[:4].astype(int)
def one(z,t=.02): z=z[z.e_mixd>t].sort_values('e_mixd',ascending=False);return z.drop_duplicates(['game','id'])
def ln(x):
    s=x.groupby('game').r_mixd.agg(['sum','size']).values;rng=np.random.default_rng(0);b=[(lambda q:q[:,0].sum()/q[:,1].sum())(s[rng.integers(0,len(s),len(s))]) for _ in range(2000)]
    return f"{(x.r_mixd>0).sum()}-{(x.r_mixd<0).sum()} {x.r_mixd.sum():+.1f}u {x.r_mixd.mean():+.1%} [{np.quantile(b,.025):+.0%},{np.quantile(b,.975):+.0%}]"
for w in('op','cur'):
    for y in(2025,2026):
        z=R[(R.when==w)&(R.y4==y)];print(w,y,len(z),'log loss ours',round(ll(z.p,z.y),4),'book',round(ll(z.b,z.y),4),'mix',round(ll(z.mix,z.y),4),'|',{t:ln(one(z,t)) for t in(.01,.02,.03,.04)})
    x=one(R[R.when==w]);print('  both',ln(x));print('  part',{k:(len(v),f'{v.r_mixd.mean():+.0%}') for k,v in x.groupby('per')},'stat',{k:(len(v),f'{v.r_mixd.mean():+.0%}') for k,v in x.groupby('s')},'side',{k:(len(v),f'{v.r_mixd.mean():+.0%}') for k,v in x.groupby('s_mixd')},'price',{str(k):(len(v),f'{v.r_mixd.mean():+.0%}') for k,v in x.groupby(pd.cut(np.where(x.s_mixd=='o',x.o,x.u),[-1000,-130,-100,120,1000]))})
z=R[R.when=='cur'];print({k:(len(v),round(ll(v.p,v.y),4),round(ll(v.b,v.y),4)) for k,v in z.groupby(['s','per'])})
