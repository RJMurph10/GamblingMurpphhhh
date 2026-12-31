from m5 import *
def line(x,c='r_mixd'):
    if not len(x): return '-'
    g=x.groupby('game')[c].agg(['sum','size']);rng=np.random.default_rng(0);s=g.values;b=[(lambda q:q[:,0].sum()/q[:,1].sum())(s[rng.integers(0,len(s),len(s))]) for _ in range(1500)]
    return f"{(x[c]>0).sum()}-{(x[c]<0).sum()} {x[c].sum():+.1f}u {x[c].mean():+.1%} [{np.quantile(b,.025):+.0%},{np.quantile(b,.975):+.0%}] P(<0)={np.mean(np.array(b)<0):.2f}"
for t in(0,.02,.03,.04):
    for w in('op','cur'):
        a=best(A[A.when==w],'mixd');b=best(B[B.when==w],'mixd');a,b=a[a.e_mixd>t],b[b.e_mixd>t];print(f'mix>{t:.0%}',w,'2025',line(a),'| 2026',line(b),'| both',line(pd.concat([a.assign(game='a'+a.game),b])))
b=best(B[B.when=='cur'],'mixd')
print('PASSING YARDS by part, 2026 last price');
for p in('1','2','3','4','h1'):
    z=B[(B.when=='cur')&(B.s=='py')&(B.per==p)];x=b[(b.s=='py')&(b.per==p)];print(p,len(z),'log loss ours',round(ll(z.p,z.y),3),'book',round(ll(z.b,z.y),3),'bets>0',line(x[x.e_mixd>0]),{k:len(v) for k,v in x[x.e_mixd>0].groupby('s_mixd')},'blind over/under',f"{np.where(z.y,dec(z.o)-1,-1).mean():+.0%} {np.where(~z.y,dec(z.u)-1,-1).mean():+.0%}")
print('one bet a player a game');
for t in(.02,):
    for nm,R in(('2025',A),('2026',B)):
        for w in('op','cur'):
            x=best(R[R.when==w],'mixd');x=x[x.e_mixd>t].sort_values('e_mixd',ascending=False).drop_duplicates(['game','id']);print(nm,w,line(x),{f'{a}{b}':f'{len(v)} {v.r_mixd.mean():+.0%}' for (a,b),v in x.groupby(['s','per'])})
# drop back to simple check: same edge using random shuffled model
z=B[B.when=='cur'];rng=np.random.default_rng(3);o=[]
for i in range(200):
    q=z.copy();q['p']=np.clip(q.b+rng.permutation((q.p-q.b).values),.05,.95);x=prep(q);x=best(x,'mixd');o.append(x[x.e_mixd>.02].r_mixd.mean())
print('shuffled model, mix>2%: average',np.mean(o).round(3),'95th',np.quantile(o,.95).round(3))
