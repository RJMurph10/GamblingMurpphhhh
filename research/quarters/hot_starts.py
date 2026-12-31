import pandas as pd,numpy as np,sys;sys.path.insert(0,'/tmp/q');import t3
from t3 import dec
def tend(lg):
    d=t3.load(lg).sort_values('date');out=[]
    for per,g in d.groupby('per'):
        g=g[g.dk_s.notna()&g.dk_t.notna()].copy();
        if len(g)<250: continue
        g['rm']=g.h-g.a+g.dk_s;g['rt']=g.h+g.a-g.dk_t
        L=pd.concat([g[['id','date','season']].assign(tm=g.hm,rm=g.rm,rt=g.rt),g[['id','date','season']].assign(tm=g.aw,rm=-g.rm,rt=g.rt)]).sort_values('date')
        k=L.groupby(['season','tm'])
        for c in('rm','rt'): L[c+'p']=(k[c].cumsum()-L[c])
        L['n']=k.cumcount()
        for c in('rm','rt'): L[c+'l']=k[c].transform(lambda s:s.shift().rolling(5,min_periods=4).mean())
        a=L.set_index(['id','tm'])[['rmp','rtp','n','rml','rtl']]
        g=g.join(a.add_prefix('H'),on=['id','hm']).join(a.add_prefix('A'),on=['id','aw']);mn=4 if lg in('nfl','ncaaf') else 8;sh=mn*2
        g=g[(g.Hn>=mn)&(g.An>=mn)]
        g['em']=g.Hrmp/(g.Hn+sh)-g.Armp/(g.An+sh);g['et']=(g.Hrtp/(g.Hn+sh)+g.Artp/(g.An+sh))/2;g['em5']=g.Hrml-g.Arml;g['et5']=(g.Hrtl+g.Artl)/2
        for nm,e,res,a_,b_ in(('spread',g.em,g.rm,g.dk_sh,g.dk_sa),('total',g.et,g.rt,g.dk_to,g.dk_tu),('spread last5',g.em5,g.rm,g.dk_sh,g.dk_sa),('total last5',g.et5,g.rt,g.dk_to,g.dk_tu)):
            ok=e.notna();e,res,a1,b1=e[ok],res[ok],a_[ok],b_[ok];se=g.season[ok];q=e.abs()>=e.abs().quantile(.75);pr=np.where(e>0,a1,b1);w=np.sign(res)==np.sign(e);u=pd.Series(np.where(res==0,0,np.where(w,dec(pr)-1,-1)),e.index);sl=np.polyfit(e,res,1)[0];r=np.corrcoef(e,res)[0,1]
            out.append((lg,per,nm,len(e),round(r,3),f'{u.mean():+.1%}',int(q.sum()),f'{u[q].mean():+.1%}',' '.join(f'{s%100}:{x:+.0%}' for s,x in u[q].groupby(se[q]).mean().items())))
    for o in out: print(*o,sep=' | ')
print('league | part | what | games | carryover corr | bet every game with the trend | strongest quarter: bets | return | by season')
for lg in sys.argv[1:]: tend(lg)
