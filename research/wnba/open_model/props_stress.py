exec(open('/tmp/wx/load.py').read())
X=X[X.n>=5].copy(); X['aspr']=X.cs.abs()
hsign=np.sign((L.cs*(L.hs-L.as_)).mean()); X['own']=np.where(X.home,X.cs,-X.cs)*(1 if hsign>0 else -1) # + = favourite
PT=['Points','Pts+Reb','Pts+Ast','Pts+Reb+Ast']; p=X[X.mkt=='Points']; r=lambda l,q:print(f'{l:52}',g(q.pu,q))
print('POINTS UNDER by spread'); 
for a,b in((0,4),(4,6),(6,8),(8,10),(10,13),(13,30)): r(f' {a}-{b}',p[(p.aspr>=a)&(p.aspr<b)])
for c in(6,7,8,9,10,12): r(f' {c}+',p[p.aspr>=c])
for c in(8,10): r(f' {c}+ favourites',p[p.own>=c]); r(f' {c}+ underdogs',p[p.own<=-c])
b=p[p.aspr>=8]
for c in(0,.05,.1,.15,.2): r(f' 8+, average {c:.0%}+ below line',b[b.gap>=c])
r(' 8+, average above line',b[b.gap<0]); r(' spread under 8, average 10%+ below line',p[(p.aspr<8)&(p.gap>=.1)])
r(' avg 10%+ below, any spread',p[p.gap>=.1])
for l,k in(('line <10',b.line<10),('10-15',b.line.between(10,15)),('15+',b.line>15),('starters',b.st==1),('bench',b.st==0),('May-Jul',b.mon<=7),('Jun-Aug',b.mon.between(6,8)),('Sep+',b.mon>=9),('opener = last line',b.opn==b.line),('price -125 or better',b.u>=-125)): r('   8+ '+l,b[k])
o=b[b.opn.notna()]; q=pd.Series(np.where(o.act==o.opn,0,np.where(o.act<o.opn,100/115,-1.)),o.index); print('   8+ at the opener, -115 assumed',g(q,o)); o=o[o.gap>=.1]; print('   8+ & avg10 opener',g(q[o.index],o))
print('COMBOS 8+'); 
for m in PT[1:]: r(' '+m,X[(X.mkt==m)&(X.aspr>=8)]); r(' '+m+' avg 10%+ below',X[(X.mkt==m)&(X.aspr>=8)&(X.gap>=.1)])
al=X[X.mkt.isin(PT)&(X.aspr>=8)]; r('any points type, one per player (points first)',al.sort_values('mkt',key=lambda s:s.map({m:i for i,m in enumerate(PT)})).drop_duplicates(['gid','k']))
ac=al[al.gap>=.1]; r(' same, avg 10%+ below',ac.sort_values('mkt',key=lambda s:s.map({m:i for i,m in enumerate(PT)})).drop_duplicates(['gid','k']))
t=X[X.mkt=='3-pointers']; r('3s under line 1.5',t[t.line==1.5]); r('3s under plus money, line 1.5',t[(t.line==1.5)&(t.u>=100)]); r('3s under line 1.5+',t[t.line>=1.5]); r('3s under 1.5, avg below 1.35',t[(t.line==1.5)&(t.gap>=.1)]); r('3s under 1.5 tough 3pt defence',t[(t.line==1.5)&(t.al_a3<t.groupby('s').al_a3.transform('median'))])
b=p[(p.aspr>=8)&(p.gap>=.1)]; print('distinct players',b.k.nunique(),'games',b.gid.nunique(),'top player',b.groupby('k').pu.sum().sort_values().tail(3).round(1).to_dict())
