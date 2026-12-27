exec(open('prep.py').read())
def show(D,m,n):
    x=D[np.asarray(m)]; 
    if len(x)<20: print(n,'n',len(x)); return
    g=x.groupby('s').agg(w=('win','sum'),n=('u','size'),u=('u','sum')); h=g.tail(5); se=x.u.std()/len(x)**.5
    print(f"  {n:52}{x.win.sum()}-{(~x.win).sum()} {x.u.sum():+.1f}u {100*x.u.mean():+.1f}% (lo {100*(x.u.mean()-1.96*se):+.0f}) up {(g.u>0).sum()}/{len(g)} | last5 {h.w.sum():.0f}-{(h.n-h.w).sum():.0f} {h.u.sum():+.1f}u up {(h.u>0).sum()}/{len(h)} win-rec {(h.w>h.n/2).sum()} | "+' '.join(f"{str(s)[-2:]}:{int(r.w)}-{int(r.n-r.w)},{r.u:+.0f}" for s,r in g.tail(6).iterrows()))
for w in'oc':
    D,C=prep('NHL',w); print('\nNHL',w); rb=(D.rest>=2)&(D.o_rest==1); p=D.ml
    for n,m in(('rested vs back-to-back',rb),(' home',rb&D.home),(' road',rb&D.away),(' opp won 2+',rb&(D.o_str>=2)),(' opp won 3+',rb&(D.o_str>=3)),(' opp won 1',rb&(D.o_str==1)),(' opp lost last',rb&(D.o_str<=-1)),(' opp won last',rb&(D.o_str>=1)),(' opp won last, home',rb&(D.o_str>=1)&D.home),(' opp won last, road',rb&(D.o_str>=1)&D.away),(' opp won 2+, -300..+150',rb&(D.o_str>=2)&p.between(-300,150)),(' opp won 3+, -300..+150',rb&(D.o_str>=3)&p.between(-300,150)),(' opp won last, -300..+150',rb&(D.o_str>=1)&p.between(-300,150)),(' opp off win by 2+',rb&(D.o_lm>.75)),(' opp beating expectations',rb&(D.o_n>=6)&(D.o_luck>=.05)),('2+ more days rest',D.rest-D.o_rest>=2),(' & opp beating expectations 5+',(D.rest-D.o_rest>=2)&(D.o_n>=6)&(D.o_luck>=.05)),(' & opp beating expectations 10+',(D.rest-D.o_rest>=2)&(D.o_n>=6)&(D.o_luck>=.1)),(' & opp won last',(D.rest-D.o_rest>=2)&(D.o_str>=1)),('no rest edge, opp won 3+',(D.rest==D.o_rest)&(D.o_str>=3)&p.between(-300,150)),('more rest (any) & opp won 3+ -300..150',(D.rest>D.o_rest)&(D.o_str>=3)&p.between(-300,150))): show(D,m,n)
D,C=prep('CLAX','c'); print('\nCLAX'); r=D.ml.between(-250,150)
for t in(.03,.06,.1,.15):
    for n,c in(('results',D.ed_elo),('prices',D.ed_mkt)):
        show(D,r&(c>=t),f'{n} {t} all'); show(D,r&(c>=t)&D.home,f'{n} {t} home'); show(D,r&(c>=t)&D.away,f'{n} {t} road')
show(D,r&D.home,'home blind'); show(D,r&D.away,'road blind'); show(D,r&D.home&(D.ed_elo>=.06)&(D.ed_mkt>=.03),'home both'); show(D,r&D.home&((D.ed_elo+D.ed_mkt)/2>=.06),'home avg .06'); show(D,r&((D.ed_elo+D.ed_mkt)/2>=.06),'avg .06'); show(D,r&((D.ed_elo+D.ed_mkt)/2>=.1),'avg .1'); show(D,r&D.home&((D.ed_elo+D.ed_mkt)/2>=.1),'home avg .1')
for k in('CBB','WCBB','NBA'):
    D,C=prep(k,'c'); print('\n'+k); rb=(D.rest>=2)&(D.o_rest==1)
    for t in(.01,.015,.02,.03,.04): show(D,D.ed_sp>=t,f'price cheaper than spread {t}'); show(D,(D.ed_sp>=t)&D.ml.between(-300,150),f'   -300..+150')
    show(D,rb,'rested vs b2b'); show(D,rb&D.ml.between(-300,150),'rested vs b2b -300..150'); show(D,(D.o_rest==1)&(D.rest>=2)&(D.ed_sp>=.02),'rested & cheap .02'); show(D,(D.str<=-5)&D.ml.between(-150,120),'lost 5+ near even'); show(D,(D.str<=-5)&D.ml.between(-250,150),'lost 5+ -250..150'); show(D,(D.str<=-4)&D.ml.between(-150,120),'lost 4+ near even')
