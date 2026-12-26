s=open('astbet.py').read(); exec(s[:s.index('D=pd.read_pickle')]); q=open('scochk.py').read(); exec(q[q.index('def r(l,q)'):q.index("print('SCORING PROPS")])
def long(Z):
    Z=Z[Z.f_n.notna()].copy(); return pd.concat([Z.assign(side='under',e=Z.f_n-Z.beu,p=Z.p_under,w=Z.w_under,be=Z.beu,pr=Z.pr_under),Z.assign(side='over',e=1-Z.f_n-Z.beo,p=Z.p_over,w=Z.w_over,be=Z.beo,pr=Z.pr_over)])
c=['gid','k','s','mkt','side','line','e','p','w','be','pr','outm']
ZA=pd.read_pickle('ZA.pkl'); ZS=pd.read_pickle('ZS.pkl'); la=long(ZA); la['mon']=pd.to_datetime(la.date).dt.strftime('%y-%m'); y=la[(la.mkt=='Assists')&(la.s=='2025-26')]
print('2025-26 assists by month, 2%+'); 
for m,g in y[y.e>.02].groupby('mon'): r(m,g)
print('line coverage by month',la[(la.mkt=='Assists')&(la.side=='under')].groupby('mon').size().to_dict())
z=ZA[(ZA.mkt=='Assists')&ZA.f_n.notna()]; print('log loss by season market/new',{s:(round(ll(g.mk,g.y),4),round(ll(g.f_n,g.y),4),len(g)) for s,g in z.groupby('s')})
old=long(ZS)[c]; new=pd.concat([old[old.mkt.isin(['Points','3-pointers','Pts+Reb'])],la[c]])
def one(x,t): return x[x.e>t].sort_values('e',ascending=False).drop_duplicates(['gid','k'])
print('\nCARD, one bet per player, flat 1u')
for l,x in(('scoring only (before)',old),('scoring + assists',new)):
    o=one(x,.01); print(l)
    for lo,hi in((.01,.03),(.03,.05),(.05,1),(.01,1),(.03,1)): r(f'  edge {lo}-{hi}',o[(o.e>lo)&(o.e<=hi)])
o=one(new,.01); print('\nby market inside the card 3%+'); 
for (m,sd),g in o[o.e>.03].groupby(['mkt','side']): r(f'  {m} {sd}',g)
print('nobody missing 3%+'); r('  ',o[(o.e>.03)&(o.outm==0)])
# rules for assists: only 5+ ; 3+ for rest
f=new[~((new.mkt=='Assists')&(new.e<=.05))]; o2=one(f,.01); print('assists only when 5+');
for lo,hi in((.01,.03),(.03,.05),(.05,1),(.01,1)): r(f'  edge {lo}-{hi}',o2[(o2.e>lo)&(o2.e<=hi)])
