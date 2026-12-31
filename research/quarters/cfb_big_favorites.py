import pandas as pd,numpy as np,t3
d=t3.load('ncaaf')
for b in('dk','op','fd','co'):
    X=t3.bets(d,b);X['fav']=np.where(X.side=='home',-X.fs,np.where(X.side=='away',X.fs,np.nan));tm=X.get('tm');X['tf']=np.where(tm=='h',-X.fs,np.where(tm=='a',X.fs,np.nan));a=X.fs.abs()
    print('=====',b)
    for lo,hi in((14,21),(21,28),(28,99),(35,99)):
        g=X[(a>=lo)&(a<hi)];print(f'spread {lo}-{hi}')
        for nm,k in(('1Q over',(g.per=='firstquarter')&(g.mk=='total')&(g.side=='over')),('1Q favorite',(g.per=='firstquarter')&(g.mk=='spread')&(g.fav>0)),('1Q fav team over',(g.per=='firstquarter')&(g.mk=='team')&(g.side=='over')&(g.tf>0)),('1H over',(g.per=='firsthalf')&(g.mk=='total')&(g.side=='over')),('1H favorite',(g.per=='firsthalf')&(g.mk=='spread')&(g.fav>0)),('1H fav team over',(g.per=='firsthalf')&(g.mk=='team')&(g.side=='over')&(g.tf>0)),('1H dog team over',(g.per=='firsthalf')&(g.mk=='team')&(g.side=='over')&(g.tf<0)),('2Q over',(g.per=='secondquarter')&(g.mk=='total')&(g.side=='over')),('3Q over',(g.per=='thirdquarter')&(g.mk=='total')&(g.side=='over')),('4Q under',(g.per=='fourthquarter')&(g.mk=='total')&(g.side=='under')),('4Q underdog',(g.per=='fourthquarter')&(g.mk=='spread')&(g.fav<0))):
            z=g[k]
            if len(z)>25: print(f'   {nm:17}',f'{(z.u>0).sum()}-{(z.u<0).sum()}',t3.summ(z))
