import pandas as pd,numpy as np,t3
from t3 import dec
def r3(x):
    if len(x)<40: return f'{len(x)}'
    y=x.groupby('season').u.mean();return f"{len(x)} {x.u.mean():+.1%} ({' '.join(f'{int(s)%100}:{v:+.0%}' for s,v in y.items())}){' *' if (y>0).all() and len(y)>2 else ''}"
def bet(g,side,o,u,line,act):
    pr=np.where(side>0,o,u).astype(float);z=(act-line)*side;ok=(np.abs(pr)>=100)&(np.abs(pr)<=300)
    return pd.DataFrame(dict(season=g.season.values,per=g.per.values,u=np.where(z==0,0,np.where(z>0,dec(pr)-1,-1))))[ok]
for lg in('nfl','ncaaf','nba','wnba','ncaab','nhl'):
    d=t3.load(lg);d['T']=d.h+d.a;d['M']=d.a-d.h   # spread bets: "over" the home line = away side
    print('=====',lg)
    # 1 quarter line that did not follow the full-game move
    rat=d.groupby('per').apply(lambda g:(g.dk_t/g.ft).median());rs=d[d.fs.abs()>3].groupby('per').apply(lambda g:(g.dk_s/g.fs).median())
    mv=(d.ft-d.ot);exp=mv*d.per.map(rat);lag=exp-(d.dk_t-d.op_t)
    for t in(.5,1):
        k=(lag.abs()>=t)&d.dk_to.notna()&d.dk_tu.notna()&d.dk_t.notna();g=d[k];print(f' total lagged {t}+:',r3(bet(g,np.sign(lag[k]).values,g.dk_to.values,g.dk_tu.values,g.dk_t.values,g['T'].values)))
    mv=(d.fs-d.os);lag=mv*d.per.map(rs)-(d.dk_s-d.op_s)
    for t in(.5,1):
        k=(lag.abs()>=t)&d.dk_sh.notna()&d.dk_sa.notna()&d.dk_s.notna();g=d[k];s=np.sign(lag[k]).values;pr=np.where(s<0,g.dk_sh,g.dk_sa);z=((g.h-g.a+g.dk_s)*-s).values;x=pd.DataFrame(dict(season=g.season.values,u=np.where(z==0,0,np.where(z>0,dec(pr)-1,-1))))[(np.abs(pr)>=100)&(np.abs(pr)<=300)];print(f' spread lagged {t}+:',r3(x))
    # 2 line out of step with its own full-game line (same book, same moment)
    for nm,b in(('DK','dk'),('opener','op')):
        ft=d.ft if b=='dk' else d.ot;fs=d.fs if b=='dk' else d.os
        res=[]
        for p,g in d.groupby('per'):
            z=g[g[b+'_t'].notna()&ft[g.index].notna()&fs[g.index].notna()&g[b+'_to'].notna()&g[b+'_tu'].notna()]
            if len(z)<200: continue
            # what this part's total usually is for that game, with the juice folded in
            io,iu=1/dec(z[b+'_to']),1/dec(z[b+'_tu']);v=z[b+'_t']+(io/(io+iu)-.5)*z[b+'_t'].std()*2.2
            X=np.c_[np.ones(len(z)),ft[z.index],fs[z.index].abs()];c=np.linalg.lstsq(X,v,rcond=None)[0];off=X@c-v;res.append(pd.DataFrame(dict(off=off/off.std(),i=z.index)))
        if res:
            r=pd.concat(res).set_index('i').off
            for t in(1.5,2):
                k=r[r.abs()>=t].index;g=d.loc[k];print(f' {nm} total out of step {t} sd:',r3(bet(g,np.sign(r[k]).values,g[b+'_to'].values,g[b+'_tu'].values,g[b+'_t'].values,g['T'].values)))
    # 3 two books disagree: take the better number
    for t in(1,2):
        k=((d.dk_t-d.fd_t).abs()>=t);g=d[k];lo=np.where(g.dk_t<g.fd_t,'dk','fd');o=[]
        for bk,side in((lo,1),(np.where(lo=='dk','fd','dk'),-1)):
            L=np.where(bk=='dk',g.dk_t,g.fd_t);po=np.where(bk=='dk',g.dk_to,g.fd_to).astype(float);pu=np.where(bk=='dk',g.dk_tu,g.fd_tu).astype(float);x=bet(g,np.full(len(g),side),po,pu,L.astype(float),g['T'].values);o.append(r3(x))
        print(f' DK and FanDuel totals {t}+ apart: over the low',o[0],'| under the high',o[1])
