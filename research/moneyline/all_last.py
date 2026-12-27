exec(open('drill.py').read().split("for w in'oc':")[0])
def extra(D,m,n):
    x=D[np.asarray(m)]; u=x.u.sort_values(ascending=False); d=x[x.ml>0]; f=x[x.ml<0]; sp=np.where(x.m+x.sp>0,1/1.1,np.where(x.m+x.sp<0,-1.,0.)); r=np.random.default_rng(0); w=pay(x.ml.values); sim=np.where(r.random((20000,len(x)))<x.nv.values,w,-1.).sum(1)
    print(f"    {n}: without best 3 {u.iloc[3:].sum():+.1f}, best 10 {u.iloc[10:].sum():+.1f} | dogs {d.win.sum()}-{(~d.win).sum()} {d.u.sum():+.1f} favs {f.win.sum()}-{(~f.win).sum()} {f.u.sum():+.1f} | same teams spread {(sp>0).sum()}-{(sp<0).sum()} {np.nansum(sp):+.1f} | luck {np.mean(sim>=u.sum()):.4f} | biggest team {x.me.value_counts().head(3).to_dict()}")
D,C=prep('CLAX','c'); a=D.home&((D.ed_elo+D.ed_mkt)/2>=.06); r=D.ml.between(-250,150)
show(D,a&r,'CLAX home, ratings 6+ better'); extra(D,a&r,'x')
for t in(.04,.05,.07,.08): show(D,D.home&((D.ed_elo+D.ed_mkt)/2>=t)&r,f'  cut {t}')
for lo,hi in((-300,130),(-200,150),(-250,180),(-400,200)): show(D,a&D.ml.between(lo,hi),f'  price {lo}..{hi}')
show(D,a&D.ml.gt(150),'  longer than +150')
for w in'co':
    D,C=prep('NBA',w); print('NBA',w)
    for n in(3,4,5,6,7): show(D,(D.str<=-n)&D.ml.between(-250,150),f'lost {n}+ at -250..150')
    m=(D.str<=-5)&D.ml.between(-250,150); extra(D,m,'x'); show(D,m&D.home,' home'); show(D,m&D.away,' road'); show(D,m&(D.o_str>-3),' opp not on a streak'); show(D,(D.str<=-5)&(D.ml>150),' longer than +150')
for k,w in(('WNBA','c'),('NHL','o'),('NHL','c'),('MLB','c'),('MLBold','c'),('NFL','c'),('CFB','c')):
    D,C=prep(k,w); show(D,(D.str<=-(3 if k in('NFL','CFB') else 5))&D.ml.between(-250,150),k+w+' losing streak')
