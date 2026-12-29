import sys,io,contextlib,json; sys.path.insert(0,'/home/claude/mb'); sys.path.insert(0,'/home/claude/rs')
import os; os.chdir('/home/claude/mb')
src=open('dev2.py').read().split("if __name__")[0].replace("G2.pkl","G3.pkl"); exec(src); F=SETS['mkt,wx,v3']
g['T']=g.ar+g.hr
d=prep('dk',range(2021,2027)); X=lambda d:np.column_stack([np.ones(len(d))]+[f.values for f in F(d)])
# live weights learned on other seasons
d['p']=loso(d,F); L=lambda d:[d.mk0+0*d.wxm-d.ft,d.wxm]; d['p2']=loso(d,L)   # p2: the live model (market ratings + weather)
R=json.load(open('/tmp/rep.json')); 
for n in('n17','n16'): d[n]=[R.get(i,{}).get(n,[np.nan])[0] for i in d.game_id]
eu=lambda p:(1-p)*(1+pay(d.un))-1; d['evl']=eu(d.p2); d['evr']=eu(d.p); d['u']=np.where(d.y.isna(),0,np.where(d.y==0,pay(d.un),-1.)); 
cu=np.where(d['T']<d.dk_c_tot,pay(d.dk_c_un),np.where(d['T']>d.dk_c_tot,-1.,0.)); d['uc']=np.where(d.dk_c_tot.notna()&d.dk_c_un.notna(),cu,np.nan)
def f(k):
    q=d[k]; r=q.u; se=r.std()/len(r)**.5 if len(r) else 0; return f'{(r>0).sum()}-{(r<0).sum()} {r.sum():+.1f}u {100*r.mean():+.1f}% z{r.mean()/se:.1f} ('+' '.join(f'{str(y)[2:]}:{v.u.sum():+.0f}/{len(v)}' for y,v in q.groupby('season'))+f') close {100*q.uc.mean():+.1f}%'
if __name__=='__main__':
    print('games',len(d),d.n17.notna().sum(),d.n16.notna().sum())
    for t in(.06,.08,.1,.12): print('site rule',t,'| old day/night',f(d.n17>=.5+t)); print('             | fixed        ',f(d.n16>=.5+t))
    for t in(0,.02,.04,.06): print('live tracked model unders EV',t,f(d.evl>t)); print('   research model unders       ',f(d.evr>t))
    for a in(.04,.06,.08,.1):
        for b in(0,.02,.04): print('BOTH site',a,'live EV',b,f((d.n16>=.5+a)&(d.evl>b)))
    k=d.n16>=.58; print('site only (live EV<0)',f(k&(d.evl<=0))); print('live only EV .02 (site <4)',f((d.evl>.02)&(d.n16<.54)))
    d.to_pickle('/home/claude/mp/tot.pkl')
