s=open('card.py').read(); exec(s[:s.index("la['mon']")])
old=long(ZS)[c]; new=pd.concat([old[old.mkt.isin(['Points','3-pointers','Pts+Reb'])],la[c]])
Z=pd.read_pickle('Z.pkl'); z=Z[(Z.mkt=='Rebounds')&Z.fu.notna()&Z.pr_over.between(-180,160)&Z.pr_under.between(-180,160)&(Z.s!='2023-24')]
rb=z.assign(side='under',e=z.fu-z.beu,p=z.p_under,w=z.w_under,be=z.beu,pr=z.pr_under,outm=0)[c]; new['gid']=new.gid.astype(str); rb['gid']=rb.gid.astype(str)
def one(x): return x[x.e>.01].sort_values('e',ascending=False).drop_duplicates(['gid','k'])
for l,x in(('no rebounds singles',new),('WITH rebound unders',pd.concat([new,rb]))):
    o=one(x); print(l)
    for lo,hi in((.05,1),(.03,.05),(.01,.03),(.03,1),(.01,1)): r(f'  {lo}-{hi}',o[(o.e>lo)&(o.e<=hi)])
o=one(pd.concat([new,rb])); print(o[o.e>.05].groupby(['s','mkt']).p.agg(['size','sum']).round(0).unstack(0).to_string())
o.to_pickle('CARD.pkl')
