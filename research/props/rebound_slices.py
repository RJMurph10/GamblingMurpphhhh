import sys; sys.path.insert(0,'hp')
from grade import *
W,O=pd.read_pickle('bk/rebW.pkl')
def prep(X):
    X=X.copy(); X['d']=(X.line-X.n_Rebounds)/X.line; X['ab']=X.spr.abs(); X['cvr']=X.rsd/X.line; X['mt']=(X.l3-X.em); X['oshare']=X.v_orb/(X.v_orb+X.v_drb); X['mine']=(X.e>.01)|(X.strong&(X.e>0)); return X[X.mine]
W,O=prep(W),prep(O); d=lambda X:X.s.isin(ORD[:2])
f=lambda x:f'{x.p.mean()*100:+6.1f}% {x.p.sum():+6.0f}u({len(x):4d})'
def row(l,m):
    a=W[m(W)];b=O[m(O)]; print(f'{l:26s} close: found {f(a[d(a)])} unseen {f(a[~d(a)])} | open: {f(b[d(b)])} unseen {f(b[~d(b)])}')
rep('current close',W); rep('current open',O); row('all',lambda X:X.e>-1)
rng=lambda c,a,b:(lambda X:(X[c]>=a)&(X[c]<b))
T={'line':[0,2,3,4,5,6,7,8,9,10,12,30],'u':[-181,-150,-130,-115,-100,110,125,161],'em':[0,18,22,26,30,34,48],'ab':[0,3,5,7,9,12,40],'rest':[0,1.5,2.5,3.5,99],'home':[0,1,2],'posn':[0,.5,1.5,3],'outm':[0,1,20,45,80,999],'outr':[0,.1,4,8,99],'mt':[-40,-4,-1.5,1.5,4,40],'cvr':[0,.3,.4,.5,.6,9],'n':[0,10,20,40,99],'stp':[0,.2,.8,1.1],'tot':[0,218,225,232,239,300],'ms':[0,3,5,7,40],'oshare':[0,.15,.22,.3,1],'ot2':[0,53,56,59,200]}
for c,bs in T.items():
    if c in W: print('--',c,W[c].describe()[['min','50%','max']].round(2).tolist()); [row(f'{c} {a}..{b}',rng(c,a,b)) for a,b in zip(bs,bs[1:])]
print('-- starter/spread sign'); [row(f'spr {a}..{b}',rng('spr',a,b)) for a,b in((-40,-7),(-7,-3),(-3,3),(3,7),(7,40))]
